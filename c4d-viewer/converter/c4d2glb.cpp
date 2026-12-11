// c4d2glb - convierte archivos de Cinema 4D (.c4d) a glTF binario (.glb)
// sin necesitar Cinema 4D instalado. Usa la librería gratuita Cineware SDK de Maxon.
//
// Uso: arrastra uno o más .c4d sobre c4d2glb.exe, o
//      c4d2glb.exe archivo.c4d [salida.glb]
//
// Qué se exporta:
//  - Toda la geometría poligonal, incluidos generadores, clonadores y deformadores
//    siempre que el archivo se haya guardado con la opción de Cinema 4D
//    "Guardar polígonos para Cineware" (activada por defecto).
//  - Normales suavizadas según la etiqueta Phong.
//  - Coordenadas UV, materiales por selección de polígonos, color base y
//    texturas de color en JPG/PNG (incrustadas en el .glb si se encuentran).
// Qué no: luces, cámaras, animación, materiales procedurales.

#ifdef _WIN32
#define NOMINMAX
#endif
#include "c4d.h"
#include "c4d_browsecontainer.h"
#include "parameter_ids/material/mbase.h"
#include "default_alien_overloads.h"

#include <cstdio>
#include <cstdint>
#include <cstring>
#include <cmath>
#include <string>
#include <vector>
#include <map>
#include <algorithm>

#ifdef _WIN32
#define NOMINMAX
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

using namespace cineware;

void GetWriterInfo(Int32& id, String& appname)
{
	id = 0;
	appname = "c4d2glb";
}

// ------------------------------------------------------------------ utilidades

static std::string ToUtf8(const String& s)
{
	Char* c = s.GetCStringCopy(STRINGENCODING_UTF8);
	std::string r = c ? c : "";
	if (c) DeleteMem(c);
	return r;
}

static std::string Lower(std::string s)
{
	for (auto& ch : s) ch = (char)tolower((unsigned char)ch);
	return s;
}

static std::string JsonEsc(const std::string& s)
{
	std::string r;
	for (unsigned char c : s)
	{
		if (c == '"' || c == '\\') { r += '\\'; r += (char)c; }
		else if (c < 0x20) { char b[8]; snprintf(b, sizeof b, "\\u%04x", c); r += b; }
		else r += (char)c;
	}
	return r;
}

static FILE* OpenUtf8(const std::string& path, const char* mode)
{
#ifdef _WIN32
	int n = MultiByteToWideChar(CP_UTF8, 0, path.c_str(), -1, nullptr, 0);
	std::wstring w(n, 0);
	MultiByteToWideChar(CP_UTF8, 0, path.c_str(), -1, &w[0], n);
	std::wstring m(mode, mode + strlen(mode));
	return _wfopen(w.c_str(), m.c_str());
#else
	return fopen(path.c_str(), mode);
#endif
}

static bool ReadAll(const std::string& path, std::vector<uint8_t>& out)
{
	FILE* f = OpenUtf8(path, "rb");
	if (!f) return false;
	fseek(f, 0, SEEK_END);
	long long n = _ftelli64(f);
	fseek(f, 0, SEEK_SET);
	if (n <= 0) { fclose(f); return false; }
	out.resize((size_t)n);
	size_t got = fread(out.data(), 1, (size_t)n, f);
	fclose(f);
	return got == (size_t)n;
}

static std::string DirOf(const std::string& p)
{
	size_t i = p.find_last_of("/\\");
	return i == std::string::npos ? std::string(".") : p.substr(0, i);
}

static std::string FileOf(const std::string& p)
{
	size_t i = p.find_last_of("/\\");
	return i == std::string::npos ? p : p.substr(i + 1);
}

struct V3 { double x, y, z; };
static V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static V3 operator*(V3 a, double s) { return {a.x * s, a.y * s, a.z * s}; }
static V3 Cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static double Dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static V3 Norm(V3 a) { double l = sqrt(Dot(a, a)); return l > 1e-30 ? a * (1.0 / l) : V3{0, 1, 0}; }
static V3 FromC4D(const Vector& v) { return {v.x, v.y, v.z}; }

// ------------------------------------------------------------------ materiales

struct Mat
{
	std::string name;
	float color[4] = {0.8f, 0.8f, 0.8f, 1.0f};
	std::string texPath;   // ruta tal como viene en el archivo
	int image = -1;        // índice de imagen glTF
	float rough = 0.6f, metal = 0.0f;
};

struct Img { std::vector<uint8_t> data; std::string mime, name; };

static std::vector<Mat> g_mats;
static std::map<BaseMaterial*, int> g_matIndex;
static std::vector<Img> g_imgs;
static std::map<std::string, int> g_imgIndex;
static std::string g_docDir;
static int g_missingTex = 0;
static bool g_verbose = false;

static std::string FindBitmap(BaseShader* sh, int depth = 0)
{
	for (; sh && depth < 16; sh = sh->GetNext())
	{
		if (sh->GetType() == Xbitmap)
		{
			std::string f = ToUtf8(sh->GetDataInstance()->GetFilename(BITMAPSHADER_FILENAME).GetString());
			if (!f.empty()) return f;
		}
		std::string r = FindBitmap(sh->GetDown(), depth + 1);
		if (!r.empty()) return r;
	}
	return "";
}

static int LoadImage(const std::string& texPath)
{
	if (texPath.empty()) return -1;
	auto it = g_imgIndex.find(texPath);
	if (it != g_imgIndex.end()) return it->second;

	std::string file = FileOf(texPath);
	std::vector<std::string> tries = {
		texPath,
		g_docDir + "\\" + texPath,
		g_docDir + "\\tex\\" + texPath,
		g_docDir + "\\" + file,
		g_docDir + "\\tex\\" + file,
	};
	int idx = -1;
	std::string ext = Lower(file.substr(file.find_last_of('.') == std::string::npos ? file.size() : file.find_last_of('.')));
	std::string mime = (ext == ".jpg" || ext == ".jpeg") ? "image/jpeg" : ext == ".png" ? "image/png" : "";
	if (mime.empty())
	{
		printf("   ! Textura en formato no compatible con glb (%s): %s\n", ext.c_str(), file.c_str());
	}
	else
	{
		Img img;
		for (auto& t : tries)
			if (ReadAll(t, img.data)) break;
		if (!img.data.empty())
		{
			img.mime = mime;
			img.name = file;
			g_imgs.push_back(std::move(img));
			idx = (int)g_imgs.size() - 1;
		}
		else
		{
			g_missingTex++;
			printf("   ! No se encontró la textura: %s\n", file.c_str());
		}
	}
	g_imgIndex[texPath] = idx;
	return idx;
}

static void FromMaterialCache(BaseMaterial* bm, Mat& m)
{
	BaseContainer& bc = bm->GetMaterialCache();
	BrowseContainer browse(&bc);
	Int32 id;
	GeData* d;
	while (browse.GetNext(&id, &d))
	{
		if (d->GetType() != DA_CONTAINER) continue;
		BaseContainer* sub = d->GetContainer();
		if (!sub) continue;
		std::string name = Lower(ToUtf8(sub->GetString(CINEWARE_MATERIAL_STANDARD_SURFACE_NAME)));
		if (g_verbose) printf("      cache: %s\n", name.c_str());
		const GeData* val = &sub->GetData(CINEWARE_MATERIAL_STANDARD_SURFACE_VALUE);
		const GeData* tex = &sub->GetData(CINEWARE_MATERIAL_STANDARD_SURFACE_TEXTURE);
		if (name == "base_color" || name == "basecolor" || name == "diffuse_color")
		{
			if (val && val->GetType() == DA_VECTOR)
			{
				Vector c = val->GetVector();
				m.color[0] = (float)c.x; m.color[1] = (float)c.y; m.color[2] = (float)c.z;
			}
			if (tex && tex->GetType() == DA_FILENAME)
				m.texPath = ToUtf8(tex->GetFilename().GetString());
			else if (tex && tex->GetType() == DA_STRING)
				m.texPath = ToUtf8(tex->GetString());
		}
		else if (name == "metalness" && val && val->GetType() == DA_REAL)
			m.metal = (float)val->GetFloat();
		else if (name == "specular_roughness" && val && val->GetType() == DA_REAL)
			m.rough = (float)val->GetFloat();
		else if ((name == "opacity") && val)
		{
			if (val->GetType() == DA_REAL) m.color[3] = (float)val->GetFloat();
			else if (val->GetType() == DA_VECTOR) m.color[3] = (float)((val->GetVector().x + val->GetVector().y + val->GetVector().z) / 3.0);
		}
		else if (name == "transmission" && val && val->GetType() == DA_REAL && val->GetFloat() > 0.01)
			m.color[3] = (float)std::max(0.15, 1.0 - val->GetFloat());
	}
}

static int GetMat(BaseMaterial* bm)
{
	if (!bm)
		return -1;
	auto it = g_matIndex.find(bm);
	if (it != g_matIndex.end()) return it->second;

	Mat m;
	m.name = ToUtf8(bm->GetName());
	if (g_verbose) printf("   Material \"%s\" (tipo %d)\n", m.name.c_str(), (int)bm->GetType());
	if (bm->GetType() == Mmaterial)
	{
		BaseContainer* bc = bm->GetDataInstance();
		if (bc->GetBool(MATERIAL_USE_COLOR, true))
		{
			Vector c = bc->GetVector(MATERIAL_COLOR_COLOR, Vector(0.8, 0.8, 0.8));
			double b = bc->GetFloat(MATERIAL_COLOR_BRIGHTNESS, 1.0);
			m.color[0] = (float)(c.x * b); m.color[1] = (float)(c.y * b); m.color[2] = (float)(c.z * b);
			m.texPath = FindBitmap(((Material*)bm)->GetShader(MATERIAL_COLOR_SHADER));
		}
		if (bc->GetBool(MATERIAL_USE_TRANSPARENCY, false))
			m.color[3] = (float)std::max(0.15, 1.0 - bc->GetFloat(MATERIAL_TRANSPARENCY_BRIGHTNESS, 1.0));
		m.rough = 0.5f;
	}
	else
	{
		// Materiales de otros motores (Redshift, Corona, V-Ray, Octane, Physical…):
		// Cinema 4D guarda una aproximación "standard surface" para Cineware.
		FromMaterialCache(bm, m);
		if (m.texPath.empty())
			m.texPath = FindBitmap(bm->GetFirstShader());
	}
	if (!m.texPath.empty())
	{
		m.image = LoadImage(m.texPath);
		if (m.image >= 0) { m.color[0] = m.color[1] = m.color[2] = 1.0f; }
	}
	for (float& c : m.color) c = std::min(1.0f, std::max(0.0f, c));
	g_mats.push_back(m);
	int idx = (int)g_mats.size() - 1;
	g_matIndex[bm] = idx;
	return idx;
}

static int DefaultMat()
{
	static int idx = -1;
	if (idx < 0)
	{
		Mat m; m.name = "Sin material";
		g_mats.push_back(m);
		idx = (int)g_mats.size() - 1;
	}
	return idx;
}

// ------------------------------------------------------------------ geometría

struct Prim
{
	std::vector<float> pos, nrm, uv;
	std::vector<uint32_t> idx;
};

struct MeshOut
{
	std::string name;
	std::map<int, Prim> prims; // material -> primitiva
};

static std::vector<MeshOut> g_meshes;
static long long g_tris = 0, g_objects = 0;

struct TexAssign
{
	BaseMaterial* mat;
	std::string restriction;
	double offX, offY, tilesX, tilesY;
	bool uvw;
};

static std::vector<TexAssign> CollectTextureTags(BaseObject* op)
{
	std::vector<TexAssign> r;
	for (BaseTag* t = op->GetFirstTag(); t; t = t->GetNext())
	{
		if (t->GetType() != Ttexture) continue;
		BaseContainer* bc = t->GetDataInstance();
		TexAssign a;
		a.mat = ((TextureTag*)t)->GetMaterial();
		if (!a.mat) continue;
		a.restriction = ToUtf8(bc->GetString(TEXTURETAG_RESTRICTION));
		a.offX = bc->GetFloat(TEXTURETAG_OFFSETX, 0.0);
		a.offY = bc->GetFloat(TEXTURETAG_OFFSETY, 0.0);
		double lx = bc->GetFloat(TEXTURETAG_LENGTHX, 1.0), ly = bc->GetFloat(TEXTURETAG_LENGTHY, 1.0);
		a.tilesX = std::fabs(lx) > 1e-9 ? 1.0 / lx : 1.0;
		a.tilesY = std::fabs(ly) > 1e-9 ? 1.0 / ly : 1.0;
		a.uvw = bc->GetInt32(TEXTURETAG_PROJECTION, TEXTURETAG_PROJECTION_UVW) == TEXTURETAG_PROJECTION_UVW;
		r.push_back(a);
	}
	return r;
}

static void EmitPolygon(PolygonObject* op, const Matrix& mg, const std::vector<TexAssign>& inherited, const std::string& name)
{
	const Vector* pts = op->GetPointR();
	const CPolygon* polys = op->GetPolygonR();
	Int32 pc = op->GetPointCount(), fc = op->GetPolygonCount();
	if (!pts || !polys || pc <= 0 || fc <= 0) return;

	// Material por polígono: las etiquetas posteriores ganan; las selecciones restringen.
	std::vector<TexAssign> tags = inherited;
	for (auto& t : CollectTextureTags(op)) tags.push_back(t);
	std::vector<int> faceTag(fc, -1);
	for (int ti = 0; ti < (int)tags.size(); ti++)
	{
		if (tags[ti].restriction.empty())
		{
			std::fill(faceTag.begin(), faceTag.end(), ti);
			continue;
		}
		for (BaseTag* t = op->GetFirstTag(); t; t = t->GetNext())
		{
			if (t->GetType() != Tpolygonselection) continue;
			if (ToUtf8(t->GetName()) != tags[ti].restriction) continue;
			BaseSelect* bs = ((SelectionTag*)t)->GetBaseSelect();
			if (!bs) break;
			for (Int32 f = 0; f < fc; f++)
				if (bs->IsSelected(f)) faceTag[f] = ti;
			break;
		}
	}

	// UVs
	UVWTag* uvtag = (UVWTag*)op->GetTag(Tuvw);
	ConstUVWHandle uvh = uvtag ? uvtag->GetDataAddressR() : nullptr;
	bool hasUV = uvtag && uvh && uvtag->GetDataCount() == fc;

	// Phong
	BaseTag* phong = op->GetTag(Tphong);
	bool smooth = phong != nullptr;
	double cosLimit = -2.0;
	if (phong)
	{
		BaseContainer* bc = phong->GetDataInstance();
		if (bc->GetBool(PHONGTAG_PHONG_ANGLELIMIT, false))
			cosLimit = cos(bc->GetFloat(PHONGTAG_PHONG_ANGLE, 0.7853981634));
	}

	// Normales de cara (sin normalizar = ponderadas por área)
	std::vector<V3> fn(fc), fnu(fc);
	for (Int32 f = 0; f < fc; f++)
	{
		const CPolygon& p = polys[f];
		V3 a = FromC4D(pts[p.a]), b = FromC4D(pts[p.b]), c = FromC4D(pts[p.c]), d = FromC4D(pts[p.d]);
		fn[f] = (p.c == p.d) ? Cross(b - a, c - a) : Cross(c - a, d - b);
		fnu[f] = Norm(fn[f]);
	}

	// Adyacencia punto -> caras
	std::vector<int> start, adj;
	if (smooth)
	{
		start.assign(pc + 1, 0);
		for (Int32 f = 0; f < fc; f++)
		{
			const CPolygon& p = polys[f];
			start[p.a + 1]++; start[p.b + 1]++; start[p.c + 1]++;
			if (p.c != p.d) start[p.d + 1]++;
		}
		for (Int32 i = 0; i < pc; i++) start[i + 1] += start[i];
		adj.resize(start[pc]);
		std::vector<int> fill(start.begin(), start.end() - 1);
		for (Int32 f = 0; f < fc; f++)
		{
			const CPolygon& p = polys[f];
			adj[fill[p.a]++] = f; adj[fill[p.b]++] = f; adj[fill[p.c]++] = f;
			if (p.c != p.d) adj[fill[p.d]++] = f;
		}
	}

	// Transformación a mundo: posición mg*v; normales con la matriz de cofactores.
	V3 v1 = FromC4D(mg.v1), v2 = FromC4D(mg.v2), v3 = FromC4D(mg.v3), off = FromC4D(mg.off);
	V3 c1 = Cross(v2, v3), c2 = Cross(v3, v1), c3 = Cross(v1, v2);
	const double S = 0.01; // cm -> m

	MeshOut mesh;
	mesh.name = name;
	for (Int32 f = 0; f < fc; f++)
	{
		const CPolygon& p = polys[f];
		int ti = faceTag[f];
		int mi = ti >= 0 ? GetMat(tags[ti].mat) : DefaultMat();
		if (mi < 0) mi = DefaultMat();
		Prim& pr = mesh.prims[mi];

		Int32 ids[4] = {p.a, p.b, p.c, p.d};
		int n = (p.c == p.d) ? 3 : 4;
		UVWStruct uvw;
		if (hasUV) UVWTag::Get(uvh, f, uvw);
		Vector uvs[4] = {uvw.a, uvw.b, uvw.c, uvw.d};

		uint32_t base = (uint32_t)(pr.pos.size() / 3);
		for (int k = 0; k < n; k++)
		{
			V3 lp = FromC4D(pts[ids[k]]);
			V3 wp = off + v1 * lp.x + v2 * lp.y + v3 * lp.z;
			V3 ln;
			if (smooth)
			{
				ln = {0, 0, 0};
				for (int j = start[ids[k]]; j < start[ids[k] + 1]; j++)
				{
					int g = adj[j];
					if (g == f || Dot(fnu[g], fnu[f]) >= cosLimit) ln = ln + fn[g];
				}
			}
			else ln = fn[f];
			V3 wn = Norm(c1 * ln.x + c2 * ln.y + c3 * ln.z);
			// C4D es zurdo con Y arriba: glTF es diestro -> invertir Z
			pr.pos.push_back((float)(wp.x * S)); pr.pos.push_back((float)(wp.y * S)); pr.pos.push_back((float)(-wp.z * S));
			pr.nrm.push_back((float)wn.x); pr.nrm.push_back((float)wn.y); pr.nrm.push_back((float)(-wn.z));
			double u = uvs[k].x, v = uvs[k].y;
			if (ti >= 0 && tags[ti].uvw)
			{
				u = (u - tags[ti].offX) * tags[ti].tilesX;
				v = (v - tags[ti].offY) * tags[ti].tilesY;
			}
			pr.uv.push_back((float)u); pr.uv.push_back((float)v);
		}
		// El espejo en Z invierte el sentido de giro: emitir (a,c,b)
		pr.idx.push_back(base); pr.idx.push_back(base + 2); pr.idx.push_back(base + 1);
		g_tris++;
		if (n == 4)
		{
			pr.idx.push_back(base); pr.idx.push_back(base + 3); pr.idx.push_back(base + 2);
			g_tris++;
		}
	}
	g_objects++;
	g_meshes.push_back(std::move(mesh));
}

static BaseDocument* g_doc = nullptr;

static bool LayerVisible(BaseObject* op)
{
	const LayerData* ld = op->GetLayerData(g_doc);
	return !ld || ld->view;
}

static void Walk(BaseObject* op, const Matrix& parentMg, bool parentVis, const std::vector<TexAssign>& inherited, const std::string& name, bool inCache)
{
	for (; op; op = op->GetNext())
	{
		Matrix mg = parentMg * op->GetMl();
		Int32 mode = op->GetEditorMode();
		bool vis = mode == MODE_OFF ? false : mode == MODE_ON ? true : parentVis;
		if (!inCache && !LayerVisible(op)) vis = false;
		std::string nm = inCache ? name : ToUtf8(op->GetName());

		std::vector<TexAssign> tags = inherited;
		for (auto& t : CollectTextureTags(op)) tags.push_back(t);

		if (vis)
		{
			BaseObject* dc = op->GetDeformCache();
			if (dc && dc->GetType() == Opolygon)
			{
				// La caché deformada está en el espacio local del objeto
				EmitPolygon((PolygonObject*)dc, mg, inherited, nm);
			}
			else
			{
				BaseObject* cache = op->GetCache();
				if (cache)
					Walk(cache, mg, true, tags, nm, true);
				else if (!op->GetBit(BIT_CONTROLOBJECT) && op->GetType() == Opolygon)
					EmitPolygon((PolygonObject*)op, mg, inherited, nm);
			}
		}
		if (op->GetDown())
			Walk(op->GetDown(), mg, vis, tags, nm, inCache);
	}
}

// ------------------------------------------------------------------ escritura GLB

static void Pad4(std::vector<uint8_t>& b, uint8_t v = 0) { while (b.size() % 4) b.push_back(v); }

static bool WriteGLB(const std::string& out)
{
	std::vector<uint8_t> bin;
	std::string bv, acc, meshes, nodes, nodeList;
	int nbv = 0, nacc = 0;

	auto addView = [&](const void* data, size_t bytes, int target) {
		Pad4(bin);
		size_t offset = bin.size();
		bin.insert(bin.end(), (const uint8_t*)data, (const uint8_t*)data + bytes);
		char buf[160];
		if (target)
			snprintf(buf, sizeof buf, "%s{\"buffer\":0,\"byteOffset\":%zu,\"byteLength\":%zu,\"target\":%d}", nbv ? "," : "", offset, bytes, target);
		else
			snprintf(buf, sizeof buf, "%s{\"buffer\":0,\"byteOffset\":%zu,\"byteLength\":%zu}", nbv ? "," : "", offset, bytes);
		bv += buf;
		return nbv++;
	};
	auto addAcc = [&](int view, int compType, size_t count, const char* type, const std::string& minmax) {
		char buf[200];
		snprintf(buf, sizeof buf, "%s{\"bufferView\":%d,\"componentType\":%d,\"count\":%zu,\"type\":\"%s\"%s}", nacc ? "," : "", view, compType, count, type, minmax.c_str());
		acc += buf;
		return nacc++;
	};

	int nmesh = 0;
	for (auto& m : g_meshes)
	{
		std::string prims;
		for (auto& kv : m.prims)
		{
			Prim& p = kv.second;
			if (p.idx.empty()) continue;
			size_t vc = p.pos.size() / 3;
			float mn[3] = {1e30f, 1e30f, 1e30f}, mx[3] = {-1e30f, -1e30f, -1e30f};
			for (size_t i = 0; i < vc; i++)
				for (int k = 0; k < 3; k++) { mn[k] = std::min(mn[k], p.pos[i * 3 + k]); mx[k] = std::max(mx[k], p.pos[i * 3 + k]); }
			char mm[200];
			snprintf(mm, sizeof mm, ",\"min\":[%g,%g,%g],\"max\":[%g,%g,%g]", mn[0], mn[1], mn[2], mx[0], mx[1], mx[2]);
			int aPos = addAcc(addView(p.pos.data(), p.pos.size() * 4, 34962), 5126, vc, "VEC3", mm);
			int aNrm = addAcc(addView(p.nrm.data(), p.nrm.size() * 4, 34962), 5126, vc, "VEC3", "");
			int aUV = addAcc(addView(p.uv.data(), p.uv.size() * 4, 34962), 5126, vc, "VEC2", "");
			int aIdx = addAcc(addView(p.idx.data(), p.idx.size() * 4, 34963), 5125, p.idx.size(), "SCALAR", "");
			char buf[200];
			snprintf(buf, sizeof buf, "%s{\"attributes\":{\"POSITION\":%d,\"NORMAL\":%d,\"TEXCOORD_0\":%d},\"indices\":%d,\"material\":%d}",
				prims.empty() ? "" : ",", aPos, aNrm, aUV, aIdx, kv.first);
			prims += buf;
			std::vector<float>().swap(p.pos); std::vector<float>().swap(p.nrm);
			std::vector<float>().swap(p.uv); std::vector<uint32_t>().swap(p.idx);
		}
		if (prims.empty()) continue;
		meshes += (nmesh ? "," : "") + std::string("{\"name\":\"") + JsonEsc(m.name) + "\",\"primitives\":[" + prims + "]}";
		nodes += (nmesh ? "," : "") + std::string("{\"name\":\"") + JsonEsc(m.name) + "\",\"mesh\":" + std::to_string(nmesh) + "}";
		nodeList += (nmesh ? "," : "") + std::to_string(nmesh);
		nmesh++;
	}

	std::string images, textures, mats;
	for (size_t i = 0; i < g_imgs.size(); i++)
	{
		int v = addView(g_imgs[i].data.data(), g_imgs[i].data.size(), 0);
		images += (i ? "," : "") + std::string("{\"name\":\"") + JsonEsc(g_imgs[i].name) + "\",\"mimeType\":\"" + g_imgs[i].mime + "\",\"bufferView\":" + std::to_string(v) + "}";
		textures += (i ? "," : "") + std::string("{\"sampler\":0,\"source\":") + std::to_string(i) + "}";
	}
	for (size_t i = 0; i < g_mats.size(); i++)
	{
		Mat& m = g_mats[i];
		char buf[400];
		snprintf(buf, sizeof buf, "\"baseColorFactor\":[%.4f,%.4f,%.4f,%.4f],\"metallicFactor\":%.3f,\"roughnessFactor\":%.3f",
			m.color[0], m.color[1], m.color[2], m.color[3], m.metal, m.rough);
		std::string pbr = buf;
		if (m.image >= 0) pbr += ",\"baseColorTexture\":{\"index\":" + std::to_string(m.image) + "}";
		mats += (i ? "," : "") + std::string("{\"name\":\"") + JsonEsc(m.name) + "\",\"doubleSided\":true,\"pbrMetallicRoughness\":{" + pbr + "}" +
			(m.color[3] < 0.999f ? ",\"alphaMode\":\"BLEND\"" : "") + "}";
	}
	if (mats.empty()) mats = "{\"name\":\"Sin material\"}";

	Pad4(bin);
	std::string json = "{\"asset\":{\"version\":\"2.0\",\"generator\":\"c4d2glb (Cineware SDK)\"},\"scene\":0,\"scenes\":[{\"nodes\":[" + nodeList + "]}]"
		",\"nodes\":[" + nodes + "],\"meshes\":[" + meshes + "],\"materials\":[" + mats + "]"
		",\"accessors\":[" + acc + "],\"bufferViews\":[" + bv + "]"
		",\"buffers\":[{\"byteLength\":" + std::to_string(bin.size()) + "}]";
	if (!images.empty())
		json += ",\"images\":[" + images + "],\"textures\":[" + textures + "],\"samplers\":[{\"magFilter\":9729,\"minFilter\":9987,\"wrapS\":10497,\"wrapT\":10497}]";
	json += "}";
	while (json.size() % 4) json += ' ';

	uint64_t total = 12 + 8 + json.size() + 8 + bin.size();
	if (total > 0xFFFFFFFFull)
	{
		printf("   ERROR: el resultado supera los 4 GB que admite un .glb.\n");
		return false;
	}
	FILE* f = OpenUtf8(out, "wb");
	if (!f) { printf("   ERROR: no se pudo escribir %s\n", out.c_str()); return false; }
	auto w32 = [&](uint32_t v) { fwrite(&v, 4, 1, f); };
	w32(0x46546C67); w32(2); w32((uint32_t)total);
	w32((uint32_t)json.size()); w32(0x4E4F534A); fwrite(json.data(), 1, json.size(), f);
	w32((uint32_t)bin.size()); w32(0x004E4942); fwrite(bin.data(), 1, bin.size(), f);
	fclose(f);
	return true;
}

// ------------------------------------------------------------------ main

static void Reset()
{
	g_mats.clear(); g_matIndex.clear(); g_imgs.clear(); g_imgIndex.clear();
	g_meshes.clear(); g_tris = 0; g_objects = 0; g_missingTex = 0;
}

static bool Convert(const std::string& in, std::string out)
{
	Reset();
	if (out.empty())
	{
		size_t dot = in.find_last_of('.');
		out = (dot == std::string::npos ? in : in.substr(0, dot)) + ".glb";
	}
	g_docDir = DirOf(in);
	printf("\n> %s\n", FileOf(in).c_str());
	printf("   Leyendo el archivo (puede tardar con archivos grandes)...\n");

	String s;
	s.SetCString(in.c_str(), -1, STRINGENCODING_UTF8);
	g_doc = LoadDocument(Filename(s), SCENEFILTER(SCENEFILTER_OBJECTS | SCENEFILTER_MATERIALS));
	if (!g_doc)
	{
		printf("   ERROR: no se pudo leer. Puede que el archivo esté dañado o sea de una versión\n"
		       "   de Cinema 4D más nueva de lo que admite esta librería.\n");
		return false;
	}
	if (!g_doc->HasCaches())
		printf("   Aviso: el archivo no trae polígonos guardados para Cineware. Solo se verán los\n"
		       "   objetos que ya eran poligonales (no generadores, clonadores ni primitivas).\n");

	Matrix id;
	std::vector<TexAssign> none;
	Walk(g_doc->GetFirstObject(), id, true, none, "", false);
	printf("   %lld objetos, %lld triángulos, %zu materiales, %zu texturas incrustadas\n",
		g_objects, g_tris, g_mats.size(), g_imgs.size());
	if (g_missingTex)
		printf("   %d texturas no se encontraron: ponlas junto al .c4d o en una carpeta \"tex\" a su lado.\n", g_missingTex);

	BaseDocument::Free(g_doc);
	if (!g_objects)
	{
		printf("   ERROR: no se encontró geometría que exportar.\n");
		return false;
	}
	printf("   Escribiendo %s ...\n", FileOf(out).c_str());
	if (!WriteGLB(out)) return false;
	printf("   Listo: %s\n", out.c_str());
	return true;
}

#ifdef _WIN32
int wmain(int argc, wchar_t** wargv)
{
	SetConsoleOutputCP(CP_UTF8);
	std::vector<std::string> args;
	for (int i = 1; i < argc; i++)
	{
		int n = WideCharToMultiByte(CP_UTF8, 0, wargv[i], -1, nullptr, 0, nullptr, nullptr);
		std::string a(n > 0 ? n - 1 : 0, 0);
		WideCharToMultiByte(CP_UTF8, 0, wargv[i], -1, &a[0], n, nullptr, nullptr);
		args.push_back(a);
	}
#else
int main(int argc, char** argv)
{
	std::vector<std::string> args(argv + 1, argv + argc);
#endif
	printf("c4d2glb - Cinema 4D a glTF (.glb) - %s\n", ToUtf8(GetLibraryVersion()).c_str());

	bool pause = true;
	std::vector<std::string> files;
	std::string outArg;
	for (auto& a : args)
	{
		if (a == "-v") g_verbose = true;
		else if (a == "--no-pause") pause = false;
		else if (Lower(a).size() > 4 && Lower(a).substr(Lower(a).size() - 4) == ".glb") outArg = a;
		else files.push_back(a);
	}
	if (files.empty())
	{
		printf("\nArrastra uno o más archivos .c4d sobre c4d2glb.exe.\n"
		       "Se creará un .glb con el mismo nombre al lado de cada uno.\n");
	}
	int fails = 0;
	for (auto& f : files)
		if (!Convert(f, files.size() == 1 ? outArg : "")) fails++;

	if (pause)
	{
		printf("\nPresiona Enter para cerrar.");
		getchar();
	}
	return fails ? 1 : 0;
}
