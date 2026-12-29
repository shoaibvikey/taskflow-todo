"""Build the bundled food lookup from USDA FoodData Central SR Legacy CSV.

Download FoodData_Central_sr_legacy_food_csv_2018-04.zip from
https://fdc.nal.usda.gov/download-datasets/ and pass its path as the first argument.
USDA FoodData Central data are public domain.
"""
import csv
import io
import json
import pathlib
import sys
import zipfile

with zipfile.ZipFile(sys.argv[1]) as archive:
    def rows(name):
        path = next(p for p in archive.namelist() if p.endswith("/" + name))
        with archive.open(path) as source:
            yield from csv.DictReader(io.TextIOWrapper(source, encoding="utf-8-sig"))

    foods = {row["fdc_id"]: row["description"] for row in rows("food.csv")}
    nutrients = {key: {} for key in foods}
    for row in rows("food_nutrient.csv"):
        if row["nutrient_id"] in ("1008", "1003", "1005", "1004") and row["fdc_id"] in nutrients and row["amount"]:
            nutrients[row["fdc_id"]][row["nutrient_id"]] = float(row["amount"])
    catalog = [
        [int(key), name, *[nutrients[key].get(n) for n in ("1008", "1003", "1005", "1004")]]
        for key, name in sorted(foods.items(), key=lambda item: item[1].lower())
        if all(n in nutrients[key] for n in ("1008", "1003", "1005", "1004"))
    ]
destination = pathlib.Path(__file__).resolve().parents[1] / "src" / "food-catalog.json"
destination.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(f"Wrote {len(catalog)} foods to {destination}")
