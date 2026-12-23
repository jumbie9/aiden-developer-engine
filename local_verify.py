"""Offline Python source verifier. Does not import or execute arbitrary source."""
import argparse, json, sys
from pathlib import Path
from safe_python import run, ScriptError
def check(path,execute=False):
    if path.is_symlink() or not path.is_file() or path.suffix.lower()!=".py" or path.stat().st_size>65536:raise ValueError("Choose a regular .py source file of at most 64 KiB.")
    source=path.read_text(encoding="utf-8")
    compile(source,str(path),"exec")
    if execute:return {"syntax":"passed","mode":"bounded Python AST interpreter","output":run(source)}
    return {"syntax":"passed","mode":"compile only; no source executed"}
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__);p.add_argument("file",type=Path);p.add_argument("--safe-run",action="store_true",help="Interpret the bounded Python subset. No imports, function definitions, filesystem, network, subprocesses or arbitrary host APIs.");a=p.parse_args()
    try:print(json.dumps(check(a.file,a.safe_run),ensure_ascii=False,indent=2))
    except (ValueError,SyntaxError,OSError,UnicodeError,RecursionError,MemoryError) as e:print(json.dumps({"status":"rejected","detail":str(e)}),file=sys.stderr);sys.exit(1)
