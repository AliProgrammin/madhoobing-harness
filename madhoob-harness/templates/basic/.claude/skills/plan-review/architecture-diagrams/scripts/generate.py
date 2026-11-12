#!/usr/bin/env python3
"""
Architecture Diagrams - Generator Script

Executes a Python diagram script and writes the picture into the project.

The Python environment is in the project, at .factory/state/architecture-diagrams/.venv.
The first run makes it. Nothing is installed globally. Run this from inside the project.

Output goes to ./output/png/ relative to where this script is invoked, or to --output-dir.
An SVG gets its icons embedded, so the one file shows the same on every page.

Usage (from the project root):
    python3 .claude/skills/plan-review/architecture-diagrams/scripts/generate.py diagram.py --outformat svg --output-dir .factory/plans
    python3 .claude/skills/plan-review/architecture-diagrams/scripts/generate.py diagram.py --name custom-name

Exit codes: 0 ok, 1 the diagram script or the setup failed, 3 Graphviz (dot) is missing.
"""

import argparse
import base64
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

# Skill directory (where this script lives)
SKILL_DIR = Path(__file__).resolve().parent.parent

def project_root():
    """The nearest folder at or above the current one that has .factory/, or None."""
    for folder in [Path.cwd(), *Path.cwd().parents]:
        if (folder / ".factory").is_dir():
            return folder
    return None


def get_venv_python():
    """Return the Python of the project's venv. The first use makes the venv."""
    root = project_root()
    if root is None:
        print(f"ERROR: no .factory folder at or above {Path.cwd()}. Run this from inside the project.")
        sys.exit(1)
    venv_python = root / ".factory" / "state" / "architecture-diagrams" / ".venv" / "bin" / "python"
    if not venv_python.exists():
        print("Python environment not found. Running setup.sh...")
        setup = subprocess.run(["bash", str(SKILL_DIR / "scripts" / "setup.sh")], cwd=str(root))
        if setup.returncode != 0 or not venv_python.exists():
            print("ERROR: setup.sh did not make the Python environment.")
            sys.exit(1)
    return str(venv_python)


def embed_icons(svg_file):
    """Put each icon file into the SVG as data, so the SVG needs no file beside it."""
    def inline(match):
        icon = Path(match.group(2))
        if not icon.is_file():
            return match.group(0)
        kind = mimetypes.guess_type(icon.name)[0] or "image/png"
        data = base64.b64encode(icon.read_bytes()).decode("ascii")
        return f'{match.group(1)}="data:{kind};base64,{data}"'
    text = svg_file.read_text(encoding="utf-8")
    svg_file.write_text(re.sub(r'(xlink:href|href)="(/[^"]+)"', inline, text), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(
        description="Generate architecture diagram from Python script",
        epilog="Output defaults to ./output/png/ relative to the current working directory."
    )
    parser.add_argument("script", help="Path to the Python diagram script")
    parser.add_argument("--outformat", default="png", choices=["png", "jpg", "svg", "pdf", "dot"],
                        help="Output format (default: png)")
    parser.add_argument("--name", help="Custom output filename (without extension)")
    parser.add_argument("--output-dir",
                        help="Custom output directory (default: ./output/png/ relative to cwd)")
    args = parser.parse_args()

    # Graphviz draws the picture. Without it nothing here can work, so say what to do.
    if shutil.which("dot") is None:
        print("ERROR: Graphviz is not installed (the 'dot' command is missing).")
        print("Install it with: brew install graphviz")
        print("Until then, draw the flow with the visual-explainer skill instead.")
        sys.exit(3)

    script_path = Path(args.script).resolve()
    if not script_path.exists():
        print(f"ERROR: Script not found: {script_path}")
        sys.exit(1)

    # Output directory: custom > ./output/png/ relative to current working directory
    if args.output_dir:
        output_dir = Path(args.output_dir).resolve()
    else:
        output_dir = Path.cwd() / "output" / "png"

    output_dir.mkdir(parents=True, exist_ok=True)

    # Run the diagram script from the output directory so diagrams lib writes there
    env = os.environ.copy()
    env["DIAGRAM_OUTPUT_DIR"] = str(output_dir)
    env["DIAGRAM_OUTFORMAT"] = args.outformat

    # If custom name provided, pass it via env
    if args.name:
        env["DIAGRAM_NAME"] = args.name

    print(f"Generating diagram from: {script_path.name}")
    print(f"Output directory: {output_dir}")

    # Use venv Python to ensure diagrams library is available
    python_exec = get_venv_python()
    print(f"Using Python: {python_exec}")

    # Execute the script with cwd set to output dir
    result = subprocess.run(
        [python_exec, str(script_path)],
        cwd=str(output_dir),
        env=env,
        capture_output=True,
        text=True
    )

    if result.returncode != 0:
        print(f"ERROR: Script failed with exit code {result.returncode}")
        if result.stderr:
            print(f"STDERR:\n{result.stderr}")
        if result.stdout:
            print(f"STDOUT:\n{result.stdout}")
        sys.exit(1)

    if result.stdout:
        print(result.stdout.rstrip())

    # Find generated files
    extensions = {args.outformat}
    generated = []
    for ext in extensions:
        for f in output_dir.glob(f"*.{ext}"):
            # Only include recently created files (within last 30 seconds)
            if f.stat().st_mtime > time.time() - 30:
                generated.append(f)

    if args.outformat == "svg":
        for f in generated:
            embed_icons(f)

    if generated:
        print(f"\n✓ Generated {len(generated)} file(s):")
        for f in sorted(generated):
            size_kb = f.stat().st_size / 1024
            print(f"  {f} ({size_kb:.1f} KB)")
    else:
        print("\nWARNING: No output files detected. The diagram script may need adjustment.")
        print("Check that the Diagram context manager is used correctly.")


if __name__ == "__main__":
    main()
