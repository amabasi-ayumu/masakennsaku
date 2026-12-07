"""総合カスタマイズ画面のHTML/CSSをブラウザー用JSへ変換する。"""
from pathlib import Path
import json

ROOT = Path(__file__).resolve().parent
# 番号順で読み込み、元のCSSカスケードとHTMLパネル順序を維持する。
css = "\n".join(p.read_text(encoding="utf-8") for p in sorted((ROOT / "customizer/css").glob("*.css")))
parts = sorted((ROOT / "customizer/html").glob("*.html"))
html = "<!DOCTYPE html>\n<html lang=\"ja\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n<title>総合カスタマイズ - 天橋 歩の検索</title>\n<style>\n" + css + "</style>\n</head>\n<body>\n"
html += "\n".join(p.read_text(encoding="utf-8") for p in parts[:2])
html += "<main>\n" + "\n".join(p.read_text(encoding="utf-8") for p in parts[2:]) + "</main>\n</body>\n</html>"
out = ROOT / "js/customizer/00-template.generated.js"
# JSON文字列化により引用符・改行を安全に保持。fetchに依存しない。
out.write_text("'use strict';\n// 自動生成ファイル。編集は customizer/html と customizer/css で行う。\nconst CUSTOMIZER_HTML = " + json.dumps(html, ensure_ascii=False) + ";\n", encoding="utf-8")
print(out)
