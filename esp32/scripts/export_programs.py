"""Rassemble les programmes compilés et leur catalogue, pour que l'appli puisse les proposer.

    PROGRAM_VERSION=... pio run -e voiture -e voiture_arret -e table
    python scripts/export_programs.py DOSSIER
"""

import configparser
import json
import os
import shutil
import sys
from pathlib import Path

ESP32 = Path(__file__).resolve().parent.parent


def published_environments():
    config = configparser.ConfigParser(interpolation=None)
    config.read(ESP32 / "platformio.ini", encoding="utf-8")
    for section in config.sections():
        if section.startswith("env:") and "custom_description" in config[section]:
            yield section.removeprefix("env:"), config[section]["custom_description"]


def main():
    version = os.environ["PROGRAM_VERSION"]
    destination = Path(sys.argv[1])
    destination.mkdir(parents=True, exist_ok=True)

    programs = []
    for name, description in published_environments():
        binary = ESP32 / ".pio" / "build" / name / "firmware.bin"
        content = binary.read_bytes()
        # Un catalogue qui ment sur la version ferait proposer la même mise à jour sans fin.
        if f"{version}\0".encode() not in content:
            sys.exit(f"{name} n'a pas été compilé avec la version {version}")
        shutil.copyfile(binary, destination / f"{name}.bin")
        programs.append({"name": name, "description": description, "file": f"{name}.bin", "size": len(content)})

    catalogue = {"version": version, "programs": programs}
    (destination / "catalogue.json").write_text(json.dumps(catalogue, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(programs)} programmes, version {version}")


if __name__ == "__main__":
    main()
