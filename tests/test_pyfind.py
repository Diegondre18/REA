from __future__ import annotations

import os

from rea.pyfind import find_python, has_worker_deps, windows_candidates


def test_skips_store_alias_and_prefers_newest(tmp_path):
    local = tmp_path / "Local"
    for ver in ("Python311", "Python313"):
        d = local / "Programs" / "Python" / ver
        d.mkdir(parents=True)
        (d / "python.exe").write_text("")
    store = tmp_path / "Microsoft" / "WindowsApps"
    store.mkdir(parents=True)
    (store / "python.exe").write_text("")

    env = {"LOCALAPPDATA": str(local), "ProgramFiles": str(tmp_path / "pf"), "PATH": str(store)}
    found = windows_candidates(env)

    assert found[0].endswith(os.path.join("Python313", "python.exe"))
    assert found[1].endswith(os.path.join("Python311", "python.exe"))
    assert not any("WindowsApps" in f for f in found)


def test_find_python_uses_first_with_deps(tmp_path):
    good = tmp_path / "good.exe"
    good.write_text("")
    assert find_python("", candidates=["bad", str(good)], check=lambda exe: exe == str(good)) == str(good)
    # el configurado se respeta si funciona
    assert find_python(str(good), candidates=["x"], check=lambda exe: True) == str(good)
    # si nada sirve, None
    assert find_python("", candidates=["a", "b"], check=lambda exe: False) is None


def test_real_interpreter_check():
    import sys

    assert has_worker_deps(sys.executable) is True
    assert has_worker_deps("/no/existe/python") is False
