"""
Geotechnical Investigation Report PDF Generator.
Exact replica of the Master Copy format:
"2. Master Copy_Manual Auger (Soil).pdf"
for EDGE2 Engineering Solutions India Pvt. Ltd.
100% Data-Driven: All borehole layers, N-values, SBC results,
and lab tests are dynamically rendered from input data.
"""

import base64
import io
import json
import math
import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Union
from xml.sax.saxutils import escape

from PIL import Image as PILImage
from reportlab.graphics.shapes import Circle, Drawing, Line, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch, mm
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    HRFlowable,
    Image,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

# Colors matching Master Copy
NAVY_BLUE = colors.HexColor("#29299b")  # Exact Dark Blue/Indigo from Master Copy
ROYAL_BLUE = colors.HexColor("#29299b")
DARK_BLUE = colors.HexColor("#29299b")
PEACH_HEADER = colors.HexColor("#fed7aa")
PEACH_LIGHT = colors.HexColor("#ffedd5")
GRAY_BG = colors.HexColor("#f8fafc")
BORDER_BLACK = colors.HexColor("#000000")
ORANGE_INDEX_BORDER = colors.HexColor("#d97706")
TEXT_BLACK = colors.HexColor("#000000")

P_WIDTH, P_HEIGHT = A4
L_WIDTH, L_HEIGHT = P_HEIGHT, P_WIDTH

MARGIN = 36
USABLE_P_WIDTH = P_WIDTH - 2 * MARGIN  # 523.27 pt
USABLE_L_WIDTH = L_WIDTH - 2 * MARGIN  # 769.89 pt

COMPANY_LEGAL_NAME = "EDGE2 ENGINEERING SOLUTIONS INDIA PRIVATE LIMITED"
COMPANY_NAME = "Edge2 Engineering Solutions India Pvt. Ltd."
WATERMARK_TEXT = "EDGE2 Engineering Solutions India Pvt. Ltd."
COMPANY_SERVICES = (
    "Soil Testing (Geotechnical Investigation), Construction & Highway Material Testing "
    "(Physical & Chemical), Non-Destructive Testing (NDT) & Third party Inspection."
)
COMPANY_ADDRESS = (
    "“Shivaganga Arcade”, B35/130,6th Cross, 6th Block, Vishweshwaraiah Layout, "
    "Ullal Upanagar, Bangalore- 560056"
)
COMPANY_CONTACT = (
    "Mail id: <font color='#0000ff'><u>info@edge2.in</u></font>&nbsp;&nbsp;&nbsp;&nbsp;"
    "Website: <font color='#0000ff'><u>www.edge2.in</u></font>&nbsp;&nbsp;&nbsp;&nbsp;"
    "Contact No: 9448377127 / 9880973810"
)

_RESOLVED_LOGO_PATH: Optional[str] = None


def get_logo_path() -> Optional[str]:
    global _RESOLVED_LOGO_PATH
    if _RESOLVED_LOGO_PATH and os.path.exists(_RESOLVED_LOGO_PATH):
        return _RESOLVED_LOGO_PATH

    curr_dir = os.path.dirname(os.path.abspath(__file__))
    candidates = [
        os.path.join(curr_dir, "edge2-logo.png"),
        os.path.join(curr_dir, "cover_img_0.png"),
        os.path.join(curr_dir, "dist", "edge2-logo.png"),
        os.path.join(curr_dir, "..", "ui", "public", "edge2-logo.png"),
        os.path.join(curr_dir, "..", "ui", "dist", "edge2-logo.png"),
        os.path.join(curr_dir, "..", "ui", "src", "assets", "edge2-logo.png"),
    ]
    for p in candidates:
        if os.path.exists(p):
            _RESOLVED_LOGO_PATH = os.path.abspath(p)
            return _RESOLVED_LOGO_PATH
    return None


ROLE_DESIGNATIONS = {
    "superadmin": "Super Administrator",
    "admin": "Administrator",
    "analyst": "Test Engineer",
    "technician": "Lab Technician",
    "mro": "Material Receiving Officer",
    "accounts": "Accounts Officer",
    "human_resource": "Human Resource Officer",
}


def _signature_person(user: Optional[Dict[str, Any]]) -> Dict[str, str]:
    if not isinstance(user, dict):
        return {"full_name": "", "designation": ""}

    role = str(user.get("role") or "")
    designation = str(user.get("designation") or ROLE_DESIGNATIONS.get(role.lower(), role))
    return {
        "full_name": str(user.get("full_name") or ""),
        "designation": designation,
    }


class MasterReportCanvas(canvas.Canvas):
    """
    Custom canvas matching the Master Copy:
    - Page 1: Outer double border, no header/footer.
    - Page 2: Index page, no header/footer.
    - Page 3+: Running header with EDGE2 logo, running footer with job title & 'Page X'
      where X starts at 1 on page 3.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.project_name = "Geotechnical Investigation"
        self.location = "Site Location"
        self.report_id = ""
        self.logo_path = get_logo_path()

    def _draw_watermark(self, w: float, h: float):
        """Draws a subtle centered diagonal watermark across every page (Portrait & Landscape)."""
        self.saveState()
        try:
            self.setFillColorRGB(0, 0, 0)
            if hasattr(self, "setFillAlpha"):
                self.setFillAlpha(0.045)
            else:
                self.setFillColorRGB(0.95, 0.95, 0.95)

            angle = math.degrees(math.atan2(h, w))  # ~55 deg Portrait, ~35 deg Landscape
            max_diag_span = math.hypot(w - 2 * MARGIN, h - 2 * MARGIN) * 0.80
            wm_font = "Helvetica-Bold"
            wm_size = 38.0
            base_w = self.stringWidth(WATERMARK_TEXT, wm_font, wm_size)
            if base_w > max_diag_span and base_w > 0:
                wm_size = wm_size * (max_diag_span / base_w)

            self.translate(w / 2.0, h / 2.0)
            self.rotate(angle)
            self.setFont(wm_font, wm_size)
            self.drawCentredString(0, -wm_size * 0.35, WATERMARK_TEXT)
        finally:
            self.restoreState()

    def showPage(self):
        w, h = self._pagesize

        # Subtle diagonal company watermark on all pages (matching document PDFs)
        self._draw_watermark(w, h)

        # Page 1: Decorative cover border matching master copy
        if self._pageNumber == 1:
            self.saveState()
            self.setStrokeColor(NAVY_BLUE)
            self.setLineWidth(1.5)
            self.rect(20, 20, w - 40, h - 40)
            self.setLineWidth(0.6)
            self.rect(24, 24, w - 48, h - 48)
            self.restoreState()

        # Page 3+: Running header & footer
        elif self._pageNumber >= 3:
            self.saveState()
            # Running Header with Logo
            if self.logo_path and os.path.exists(self.logo_path):
                try:
                    self.drawImage(
                        self.logo_path,
                        MARGIN,
                        h - 40,
                        width=72,
                        height=28,
                        preserveAspectRatio=True,
                        mask="auto",
                    )
                except Exception:
                    pass

            self.setFont("Helvetica-Bold", 8.5)
            self.setFillColor(NAVY_BLUE)
            self.drawRightString(w - MARGIN, h - 24, f"{COMPANY_LEGAL_NAME},")

            self.setFont("Helvetica", 7)
            self.setFillColor(colors.HexColor("#4b5563"))
            self.drawRightString(
                w - MARGIN,
                h - 35,
                "'Shivaganga Arcade', B35/130 6th Cross, 6th Block, Vishweshwaraiah Layout, Ullal Upanagar, Bangalore- 560056",
            )

            # Header thin line
            self.setStrokeColor(NAVY_BLUE)
            self.setLineWidth(0.8)
            self.line(MARGIN, h - 44, w - MARGIN, h - 44)

            # Running Footer
            footer_rule_y = 38
            self.setStrokeColor(colors.HexColor("#94a3b8"))
            self.setLineWidth(0.5)
            self.line(MARGIN, footer_rule_y, w - MARGIN, footer_rule_y)

            usable_footer_w = w - 2 * MARGIN

            # Right-aligned footer block: Page number on top, Report number directly below
            doc_page = self._pageNumber - 2
            page_label = f"Page {doc_page}"
            page_font = "Helvetica-Bold"
            page_font_size = 8.0
            page_label_width = self.stringWidth(page_label, page_font, page_font_size)

            report_clean = str(self.report_id or "").strip()
            report_label = f"Report No: {report_clean}" if report_clean else ""
            report_font = "Helvetica"
            report_font_size = 7.0
            report_label_width = 0.0
            max_right_col_width = min(220.0, usable_footer_w * 0.42)

            if report_label:
                for cand_size in (7.0, 6.5, 6.0, 5.5):
                    report_font_size = cand_size
                    report_label_width = self.stringWidth(report_label, report_font, cand_size)
                    if report_label_width <= max_right_col_width:
                        break
                if report_label_width > max_right_col_width:
                    ell = "..."
                    trimmed = report_label
                    while len(trimmed) > 12 and self.stringWidth(trimmed + ell, report_font, report_font_size) > max_right_col_width:
                        trimmed = trimmed[:-1]
                    report_label = trimmed.rstrip() + ell
                    report_label_width = self.stringWidth(report_label, report_font, report_font_size)

                self.setFont(page_font, page_font_size)
                self.setFillColor(colors.HexColor("#475569"))
                self.drawRightString(w - MARGIN, 24.5, page_label)

                self.setFont(report_font, report_font_size)
                self.setFillColor(colors.HexColor("#64748b"))
                self.drawRightString(w - MARGIN, 14.5, report_label)
            else:
                self.setFont(page_font, page_font_size)
                self.setFillColor(colors.HexColor("#475569"))
                self.drawRightString(w - MARGIN, 20.5, page_label)

            # Left-aligned footer text: project name & location wrapped strictly within remaining width & height
            right_block_width = max(page_label_width, report_label_width)
            max_footer_width = max(120.0, usable_footer_w - right_block_width - 18.0)

            proj_clean = (self.project_name or "Geotechnical Investigation").strip()
            loc_clean = (self.location or "").strip()
            if loc_clean:
                footer_text = f"Geotechnical Investigation for \u201c{proj_clean} at {loc_clean}\u201d."
            else:
                footer_text = f"Geotechnical Investigation for \u201c{proj_clean}\u201d."

            footer_font = "Helvetica"
            footer_font_size = 7.5
            line_height = 9.0
            footer_lines = [footer_text]
            max_footer_height = 24.0
            for candidate_size in (7.5, 7.0, 6.5, 6.0, 5.5, 5.0):
                candidate_lh = candidate_size + 1.5
                candidate_lines = simpleSplit(footer_text, footer_font, candidate_size, max_footer_width)
                footer_font_size = candidate_size
                line_height = candidate_lh
                footer_lines = candidate_lines
                if len(candidate_lines) * candidate_lh <= max_footer_height:
                    break

            if len(footer_lines) > 3:
                footer_lines = footer_lines[:3]
                last_line = footer_lines[-1].rstrip()
                while len(last_line) > 3 and self.stringWidth(last_line + "...", footer_font, footer_font_size) > max_footer_width:
                    last_line = last_line[:-1]
                footer_lines[-1] = last_line.rstrip() + "..."

            if len(footer_lines) > 1 and (len(footer_lines) - 1) * line_height > 18.0:
                line_height = 18.0 / (len(footer_lines) - 1)

            self.setFont(footer_font, footer_font_size)
            self.setFillColor(colors.HexColor("#475569"))
            total_span = (len(footer_lines) - 1) * line_height
            # Vertically align with the midpoint of the right-hand Page/Report stack (19.5 pt)
            y_pos = min(29.5, max(11.5 + total_span, 19.5 + total_span / 2.0))
            for line in footer_lines:
                self.drawString(MARGIN, y_pos, line)
                y_pos -= line_height
            self.restoreState()

        super().showPage()


def get_styles():
    ss = getSampleStyleSheet()

    styles = {
        "CoverDocId": ParagraphStyle(
            "CoverDocId",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=12,
            leading=15,
            textColor=BORDER_BLACK,
            alignment=2,  # Right
        ),
        "CoverMainTitle": ParagraphStyle(
            "CoverMainTitle",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=16,
            leading=21,
            textColor=NAVY_BLUE,
            alignment=1,  # Center
        ),
        "CoverFor": ParagraphStyle(
            "CoverFor",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=16,
            leading=21,
            textColor=NAVY_BLUE,
            alignment=1,
        ),
        "CoverProject": ParagraphStyle(
            "CoverProject",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=15.5,
            leading=21,
            textColor=NAVY_BLUE,
            alignment=1,
        ),
        "CoverSubmittedTo": ParagraphStyle(
            "CoverSubmittedTo",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=14,
            leading=18,
            textColor=BORDER_BLACK,
            alignment=1,
        ),
        "CoverClientName": ParagraphStyle(
            "CoverClientName",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=16,
            leading=21,
            textColor=NAVY_BLUE,
            alignment=1,
        ),
        "CoverDraftReport": ParagraphStyle(
            "CoverDraftReport",
            parent=ss["Normal"],
            fontName="Times-BoldItalic",
            fontSize=16,
            leading=21,
            textColor=NAVY_BLUE,
            alignment=1,
        ),
        "CoverReportBy": ParagraphStyle(
            "CoverReportBy",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=14,
            leading=18,
            textColor=BORDER_BLACK,
            alignment=1,
        ),
        "CoverCompanyName": ParagraphStyle(
            "CoverCompanyName",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=14,
            leading=18,
            textColor=BORDER_BLACK,
            alignment=1,
        ),
        "CoverServicesHeading": ParagraphStyle(
            "CoverServicesHeading",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=14,
            leading=18,
            textColor=NAVY_BLUE,
            alignment=1,
        ),
        "CoverServicesBody": ParagraphStyle(
            "CoverServicesBody",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=11.5,
            leading=15.5,
            textColor=BORDER_BLACK,
            alignment=1,
        ),
        "CoverAddress": ParagraphStyle(
            "CoverAddress",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor("#222222"),
            alignment=1,
        ),
        "CoverContact": ParagraphStyle(
            "CoverContact",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=9.5,
            leading=13.5,
            textColor=colors.HexColor("#222222"),
            alignment=1,
        ),
        "SectionHeading": ParagraphStyle(
            "SectionHeading",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=14,
            leading=18,
            textColor=NAVY_BLUE,
            spaceBefore=10,
            spaceAfter=4,
        ),
        "SubSectionHeading": ParagraphStyle(
            "SubSectionHeading",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=12,
            leading=15.5,
            textColor=NAVY_BLUE,
            spaceBefore=8,
            spaceAfter=3,
        ),
        "SubSubSectionHeading": ParagraphStyle(
            "SubSubSectionHeading",
            parent=ss["Normal"],
            fontName="Times-BoldItalic",
            fontSize=12,
            leading=15.5,
            textColor=NAVY_BLUE,
            spaceBefore=6,
            spaceAfter=2,
        ),
        "TableSubHeading": ParagraphStyle(
            "TableSubHeading",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=9.5,
            leading=13,
            textColor=BORDER_BLACK,
            spaceBefore=6,
            spaceAfter=4,
        ),
        "BodyJustified": ParagraphStyle(
            "BodyJustified",
            parent=ss["Normal"],
            fontName="Times-Roman",
            fontSize=9.5,
            leading=13.5,
            textColor=BORDER_BLACK,
            alignment=4,  # Justify
            spaceAfter=4,
        ),
        "BulletItem": ParagraphStyle(
            "BulletItem",
            parent=ss["Normal"],
            fontName="Times-Roman",
            fontSize=9.5,
            leading=13.5,
            textColor=BORDER_BLACK,
            leftIndent=14,
            spaceAfter=2,
        ),
        "TableHeaderCenter": ParagraphStyle(
            "TableHeaderCenter",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=8,
            leading=10.5,
            textColor=BORDER_BLACK,
            alignment=1,
        ),
        "TableCellCenter": ParagraphStyle(
            "TableCellCenter",
            parent=ss["Normal"],
            fontName="Times-Roman",
            fontSize=7.5,
            leading=9.5,
            textColor=BORDER_BLACK,
            alignment=1,
        ),
        "TableCellBoldCenter": ParagraphStyle(
            "TableCellBoldCenter",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=7.5,
            leading=9.5,
            textColor=BORDER_BLACK,
            alignment=1,
        ),
        "TableCellLeft": ParagraphStyle(
            "TableCellLeft",
            parent=ss["Normal"],
            fontName="Times-Roman",
            fontSize=7.5,
            leading=9.5,
            textColor=BORDER_BLACK,
            alignment=0,
        ),
        "TableCellBoldLeft": ParagraphStyle(
            "TableCellBoldLeft",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=8,
            leading=10,
            textColor=BORDER_BLACK,
            alignment=0,
        ),
        "DividerTitle": ParagraphStyle(
            "DividerTitle",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=26,
            leading=32,
            textColor=ROYAL_BLUE,
            alignment=1,
            spaceBefore=140,
            spaceAfter=15,
        ),
        "DividerSubtitle": ParagraphStyle(
            "DividerSubtitle",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=16,
            leading=22,
            textColor=DARK_BLUE,
            alignment=1,
            spaceAfter=10,
        ),
        "PhotoCaption": ParagraphStyle(
            "PhotoCaption",
            parent=ss["Normal"],
            fontName="Times-Bold",
            fontSize=9,
            leading=12,
            textColor=BORDER_BLACK,
            alignment=1,
            spaceBefore=6,
            spaceAfter=16,
        ),
    }
    return styles


def format_report_date(date_val: Any, fallback_today: bool = True) -> str:
    """Formats any supported date value strictly as dd/mm/yyyy (e.g. 20/12/2026)."""
    if not date_val:
        return datetime.now().strftime("%d/%m/%Y") if fallback_today else "-"

    if isinstance(date_val, datetime):
        return date_val.strftime("%d/%m/%Y")

    s = str(date_val).strip()
    if not s:
        return datetime.now().strftime("%d/%m/%Y") if fallback_today else "-"

    iso_part = s.replace("Z", "+00:00").split("T")[0].split(" ")[0].strip()
    try:
        dt = datetime.fromisoformat(iso_part)
        return dt.strftime("%d/%m/%Y")
    except Exception:
        pass

    for fmt in (
        "%Y-%m-%d",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%Y/%m/%d",
        "%d-%m-%y",
        "%d/%m/%y",
        "%d.%m.%Y",
        "%d.%m.%y",
        "%d %b %Y",
        "%d %B %Y",
        "%b %d, %Y",
        "%B %d, %Y",
    ):
        for candidate in (iso_part, s):
            try:
                return datetime.strptime(candidate, fmt).strftime("%d/%m/%Y")
            except ValueError:
                continue

    return s


def format_display_date(date_val: Any) -> str:
    return format_report_date(date_val, fallback_today=True)


def compute_n_value(row: Dict[str, Any], method_of_boring: str = "") -> str:
    """
    Computes standard penetration test N-value dynamically:
    - For Disturbed Soil (DS): returns '-'
    - For SPT: N = spt2 + spt3.
      If rotary drilling: limit = 100; otherwise limit = 50.
      If spt2 >= limit or spt3 >= limit or raw_n > limit: returns '>50' (or '>100')
    """
    nature = str(row.get("natureOfSampling") or "").upper().strip()
    if nature == "DS":
        return "-"

    is_rotary = "rotary" in str(method_of_boring).lower()
    limit = 100 if is_rotary else 50

    spt2_val = row.get("spt2")
    spt3_val = row.get("spt3")

    spt2_num = None
    spt3_num = None
    try:
        if spt2_val not in (None, "", "-"):
            spt2_num = float(spt2_val)
    except (ValueError, TypeError):
        pass

    try:
        if spt3_val not in (None, "", "-"):
            spt3_num = float(spt3_val)
    except (ValueError, TypeError):
        pass

    if spt2_num is not None and spt3_num is not None:
        raw_n = spt2_num + spt3_num
        if raw_n > limit or spt2_num >= limit or spt3_num >= limit:
            return f">{limit}"
        return str(int(round(raw_n)))

    # Fallback to direct nValue or fieldNValue if provided
    for k in ["nValue", "fieldNValue", "n_value"]:
        val = row.get(k)
        if val not in (None, "", "-"):
            try:
                num = float(val)
                if num > limit:
                    return f">{limit}"
                return str(int(round(num)))
            except (ValueError, TypeError):
                return str(val)

    return "-"


def get_strata_at_depth(bh_logs: List[Dict[str, Any]], depth: float) -> str:
    """Finds the strata description at a specific depth from borehole logs."""
    if not bh_logs:
        return "Soil"
    for row in bh_logs:
        try:
            f_d = float(row.get("fromDepth") or 0.0)
            t_d = float(row.get("toDepth") or row.get("depth") or 0.0)
            if f_d < depth <= t_d:
                return row.get("soilType") or row.get("description") or "Soil"
        except (ValueError, TypeError):
            continue
    last = bh_logs[-1]
    return last.get("soilType") or last.get("description") or "Soil"


def _decode_base64_to_png_buffer(b64_str: Optional[str]) -> Optional[tuple]:
    """Decodes a base64 image string/data URL into (BytesIO PNG buffer, orig_w, orig_h)."""
    if not b64_str or not isinstance(b64_str, str):
        return None
    raw = b64_str.strip()
    if not raw:
        return None
    if "," in raw and raw.lower().startswith("data:"):
        raw = raw.split(",", 1)[1].strip()
    try:
        img_bytes = base64.b64decode(raw, validate=False)
        pil_img = PILImage.open(io.BytesIO(img_bytes))
        pil_img.load()
    except Exception:
        return None
    orig_w, orig_h = pil_img.size
    if orig_w <= 0 or orig_h <= 0:
        return None
    if pil_img.mode in ("RGBA", "LA") or (pil_img.mode == "P" and "transparency" in pil_img.info):
        rgba = pil_img.convert("RGBA")
        bg = PILImage.new("RGB", rgba.size, (255, 255, 255))
        bg.paste(rgba, mask=rgba.split()[3])
        pil_img = bg
    elif pil_img.mode != "RGB":
        pil_img = pil_img.convert("RGB")
    out_buf = io.BytesIO()
    pil_img.save(out_buf, format="PNG")
    out_buf.seek(0)
    return out_buf, orig_w, orig_h


def build_site_photo_entries(raw_photos: Any) -> List[Dict[str, Any]]:
    """Normalizes and decodes uploaded site photos into ready-to-render report entries."""
    if not isinstance(raw_photos, list):
        return []
    entries = []
    for item in raw_photos:
        b64_val = None
        caption = ""
        if isinstance(item, str):
            b64_val = item
        elif isinstance(item, dict):
            b64_val = (
                item.get("image")
                or item.get("dataUrl")
                or item.get("url")
                or item.get("src")
                or item.get("base64")
            )
            caption = str(
                item.get("caption")
                or item.get("description")
                or item.get("details")
                or item.get("label")
                or ""
            ).strip()
        decoded = _decode_base64_to_png_buffer(b64_val)
        if decoded is not None:
            out_buf, orig_w, orig_h = decoded
            entries.append({
                "buffer": out_buf,
                "orig_w": orig_w,
                "orig_h": orig_h,
                "caption": caption,
            })
    return entries


def build_site_photo_slot_flowable(photo_entry: Dict[str, Any], fig_idx: int, styles: Dict[str, Any]) -> Table:
    """Builds one horizontally centered photo + centered caption slot (2 slots per portrait page)."""
    frame_w = USABLE_P_WIDTH - 12
    img_row_h = 292
    cap_row_h = 68
    max_img_w = 420.0
    max_img_h = 280.0

    orig_w = float(photo_entry["orig_w"])
    orig_h = float(photo_entry["orig_h"])
    scale = min(max_img_w / orig_w, max_img_h / orig_h)
    draw_w = orig_w * scale
    draw_h = orig_h * scale

    rl_img = Image(photo_entry["buffer"], width=draw_w, height=draw_h)
    rl_img.hAlign = "CENTER"

    caption_text = photo_entry.get("caption") or ""
    if caption_text:
        caption_html = f"<b>Image {fig_idx}: {escape(caption_text)}</b>"
    else:
        caption_html = f"<b>Image {fig_idx}</b>"

    cap_style = ParagraphStyle(
        "SitePhotoCaptionCentered",
        parent=styles["PhotoCaption"],
        alignment=1,
        spaceBefore=0,
        spaceAfter=0,
        leading=12.5,
    )

    slot_table = Table(
        [
            [rl_img],
            [Paragraph(caption_html, cap_style)],
        ],
        colWidths=[frame_w],
        rowHeights=[img_row_h, cap_row_h],
    )
    slot_table.setStyle(
        TableStyle([
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("VALIGN", (0, 0), (0, 0), "MIDDLE"),
            ("VALIGN", (0, 1), (0, 1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (0, 0), 4),
            ("BOTTOMPADDING", (0, 0), (0, 0), 4),
            ("TOPPADDING", (0, 1), (0, 1), 6),
            ("BOTTOMPADDING", (0, 1), (0, 1), 4),
        ])
    )
    return slot_table


def build_site_layout_page_flowable(site_layout_b64: Optional[str]) -> Optional[Table]:
    """Builds a full-frame centered flowable for the uploaded job site layout base64 image."""
    if not site_layout_b64 or not isinstance(site_layout_b64, str):
        return None

    raw = site_layout_b64.strip()
    if not raw:
        return None

    if "," in raw and raw.lower().startswith("data:"):
        raw = raw.split(",", 1)[1].strip()

    try:
        img_bytes = base64.b64decode(raw, validate=False)
        pil_img = PILImage.open(io.BytesIO(img_bytes))
        pil_img.load()
    except Exception:
        return None

    orig_w, orig_h = pil_img.size
    if orig_w <= 0 or orig_h <= 0:
        return None

    # Normalize alpha/palette images onto a clean white background for consistent PDF rendering
    if pil_img.mode in ("RGBA", "LA") or (pil_img.mode == "P" and "transparency" in pil_img.info):
        rgba = pil_img.convert("RGBA")
        bg = PILImage.new("RGB", rgba.size, (255, 255, 255))
        bg.paste(rgba, mask=rgba.split()[3])
        pil_img = bg
    elif pil_img.mode != "RGB":
        pil_img = pil_img.convert("RGB")

    out_buf = io.BytesIO()
    pil_img.save(out_buf, format="PNG")
    out_buf.seek(0)

    # Frame usable interior (frame_p has default leftPadding=6, rightPadding=6, height = P_HEIGHT - 92)
    frame_w = USABLE_P_WIDTH - 12
    frame_h = P_HEIGHT - 92 - 2
    max_img_w = frame_w - 16
    max_img_h = frame_h - 16

    scale = min(max_img_w / float(orig_w), max_img_h / float(orig_h))
    draw_w = orig_w * scale
    draw_h = orig_h * scale

    rl_img = Image(out_buf, width=draw_w, height=draw_h)
    rl_img.hAlign = "CENTER"

    centered_table = Table([[rl_img]], colWidths=[frame_w], rowHeights=[frame_h])
    centered_table.setStyle(
        TableStyle([
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ])
    )
    return centered_table


_IS6403_BCF_ROWS = [
    (0.0, 5.14, 1.00, 0.00),
    (5.0, 6.49, 1.57, 0.45),
    (10.0, 8.35, 2.47, 1.22),
    (15.0, 10.98, 3.94, 2.65),
    (20.0, 14.83, 6.40, 5.39),
    (25.0, 20.72, 10.66, 10.88),
    (30.0, 30.14, 18.40, 22.40),
    (35.0, 46.12, 33.30, 48.03),
    (40.0, 75.31, 64.20, 109.41),
    (45.0, 138.88, 134.88, 271.76),
    (50.0, 266.89, 319.07, 762.89),
]

_IS8009_FOOTING_WIDTHS = [1.5, 2.0, 3.0, 4.0, 5.0, 6.0]
_IS8009_SETTLEMENT_DATA = [
    (5.0, [0.12, 0.14, 0.16, 0.17, 0.18, 0.18]),
    (10.0, [0.03, 0.032, 0.037, 0.039, 0.04, 0.04]),
    (15.0, [0.017, 0.018, 0.021, 0.022, 0.023, 0.023]),
    (20.0, [0.013, 0.014, 0.016, 0.016, 0.017, 0.017]),
    (25.0, [0.009, 0.01, 0.012, 0.013, 0.014, 0.014]),
    (30.0, [0.0075, 0.008, 0.009, 0.0094, 0.01, 0.01]),
    (35.0, [0.006, 0.0068, 0.0075, 0.008, 0.0082, 0.0085]),
    (40.0, [0.0054, 0.0059, 0.0065, 0.0069, 0.007, 0.007]),
    (45.0, [None, 0.0054, 0.0058, 0.006, 0.0061, 0.0062]),
    (50.0, [None, 0.0048, 0.0052, 0.0055, 0.0057, 0.0058]),
    (55.0, [None, 0.0043, 0.0047, 0.0049, 0.005, 0.005]),
    (60.0, [None, 0.0038, 0.0042, 0.0045, 0.0046, 0.0046]),
]
_IS8009_FOX_CURVES = [
    (1.0, [(0.0, 1.0), (0.2, 0.94), (0.4, 0.87), (0.6, 0.81), (0.8, 0.76), (1.0, 0.72), (1.2, 0.67), (1.4, 0.62), (1.6, 0.57), (1.8, 0.53), (2.0, 0.5)]),
    (9.0, [(0.0, 1.0), (0.2, 0.91), (0.4, 0.83), (0.6, 0.77), (0.8, 0.73), (1.0, 0.72), (1.2, 0.7), (1.4, 0.67), (1.6, 0.63), (1.8, 0.58), (2.0, 0.5)]),
    (25.0, [(0.0, 1.0), (0.2, 0.88), (0.4, 0.8), (0.6, 0.75), (0.8, 0.72), (1.0, 0.72), (1.2, 0.71), (1.4, 0.69), (1.6, 0.66), (1.8, 0.61), (2.0, 0.5)]),
    (100.0, [(0.0, 1.0), (0.2, 0.85), (0.4, 0.77), (0.6, 0.73), (0.8, 0.72), (1.0, 0.72), (1.2, 0.71), (1.4, 0.68), (1.6, 0.63), (1.8, 0.58), (2.0, 0.5)]),
]


def _parse_float(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return None if math.isnan(val) or math.isinf(val) else float(val)
    s = str(val).strip()
    if not s or s.lower() in ("-", "na", "n/a", "null", "none"):
        return None
    try:
        v = float(s)
        return None if math.isnan(v) or math.isinf(v) else v
    except ValueError:
        return None


def _interp_pts(pts: List[tuple], x: float) -> Optional[float]:
    if len(pts) < 2:
        return None
    if x <= pts[0][0]:
        x0, y0 = pts[0]
        x1, y1 = pts[1]
        return y0 if x1 == x0 else y0 + ((x - x0) * (y1 - y0)) / (x1 - x0)
    if x >= pts[-1][0]:
        x0, y0 = pts[-2]
        x1, y1 = pts[-1]
        return y1 if x1 == x0 else y0 + ((x - x0) * (y1 - y0)) / (x1 - x0)
    for i in range(len(pts) - 1):
        x0, y0 = pts[i]
        x1, y1 = pts[i + 1]
        if x0 <= x <= x1:
            return y0 if x1 == x0 else y0 + ((x - x0) * (y1 - y0)) / (x1 - x0)
    return None


def _compute_is8009_sf(n_val: float, b_val: float) -> Optional[float]:
    if n_val <= 0 or b_val <= 0:
        return None
    widths = _IS8009_FOOTING_WIDTHS
    b_c = min(b_val, widths[-1])
    b_li = len(widths) - 2
    for i in range(len(widths) - 1):
        if widths[i] <= b_c <= widths[i + 1]:
            b_li = i
            break
    if b_c <= widths[0]:
        b_li = 0
    b_hi = min(b_li + 1, len(widths) - 1)
    b0, b1 = widths[b_li], widths[b_hi]

    n_rows = [r[0] for r in _IS8009_SETTLEMENT_DATA]
    n_li = 0
    for i in range(len(n_rows) - 1):
        if n_rows[i] <= n_val <= n_rows[i + 1]:
            n_li = i
            break
    if n_val <= n_rows[0]:
        n_li = 0
    if n_val >= n_rows[-1]:
        n_li = len(n_rows) - 2
    n_hi = min(n_li + 1, len(n_rows) - 1)

    v00, v01 = _IS8009_SETTLEMENT_DATA[n_li][1][b_li], _IS8009_SETTLEMENT_DATA[n_li][1][b_hi]
    v10, v11 = _IS8009_SETTLEMENT_DATA[n_hi][1][b_li], _IS8009_SETTLEMENT_DATA[n_hi][1][b_hi]
    r0 = v00 + ((b_c - b0) / (b1 - b0)) * (v01 - v00) if (v00 is not None and v01 is not None and b0 != b1) else (v00 if v00 is not None else v01)
    r1 = v10 + ((b_c - b0) / (b1 - b0)) * (v11 - v10) if (v10 is not None and v11 is not None and b0 != b1) else (v10 if v10 is not None else v11)
    if r0 is None or r1 is None:
        return None
    n0, n1 = n_rows[n_li], n_rows[n_hi]
    return r0 if n0 == n1 else r0 + ((n_val - n0) / (n1 - n0)) * (r1 - r0)


def _compute_is8009_if(d_val: float, l_val: float, b_val: float) -> Optional[float]:
    if l_val <= 0 or b_val <= 0:
        return None
    sqrt_lb = math.sqrt(l_val * b_val)
    if sqrt_lb <= 0:
        return None
    dr = min(d_val / sqrt_lb, 2.0)
    lb_r = max(1.0, min(100.0, l_val / b_val))
    lo = len(_IS8009_FOX_CURVES) - 2
    for i in range(len(_IS8009_FOX_CURVES) - 1):
        if _IS8009_FOX_CURVES[i][0] <= lb_r <= _IS8009_FOX_CURVES[i + 1][0]:
            lo = i
            break
    hi = min(lo + 1, len(_IS8009_FOX_CURVES) - 1)
    if_lo = _interp_pts(_IS8009_FOX_CURVES[lo][1], dr)
    if_hi = _interp_pts(_IS8009_FOX_CURVES[hi][1], dr)
    if if_lo is None or if_hi is None:
        return None
    lb0, lb1 = _IS8009_FOX_CURVES[lo][0], _IS8009_FOX_CURVES[hi][0]
    t = 0.0 if lb1 == lb0 else (lb_r - lb0) / (lb1 - lb0)
    return if_lo + t * (if_hi - if_lo)


def _parse_overburden_points(overburden_rows: Any) -> List[tuple]:
    """Parses overburden_correction_data rows into sorted (pressure, correction) tuples."""
    if not overburden_rows:
        return []
    rows = overburden_rows
    if isinstance(rows, str):
        try:
            rows = json.loads(rows)
        except Exception:
            return []
    if not isinstance(rows, list):
        return []
    pts = []
    for r in rows:
        if not isinstance(r, dict):
            continue
        p = _parse_float(r.get("pressure"))
        c = _parse_float(r.get("correction"))
        if p is not None and c is not None:
            pts.append((p, c))
    pts.sort(key=lambda item: item[0])
    return pts


def _parse_bcf_rows(bcf_rows: Any) -> List[tuple]:
    """Parses bearing_capacity_factors_data rows into sorted (phi, nc, nq, ng) tuples."""
    if not bcf_rows:
        return list(_IS6403_BCF_ROWS)
    rows = bcf_rows
    if isinstance(rows, str):
        try:
            rows = json.loads(rows)
        except Exception:
            return list(_IS6403_BCF_ROWS)
    if not isinstance(rows, list):
        return list(_IS6403_BCF_ROWS)
    parsed = []
    for r in rows:
        if not isinstance(r, dict):
            continue
        phi = _parse_float(r.get("phi"))
        nc = _parse_float(r.get("nc"))
        nq = _parse_float(r.get("nq"))
        ng = _parse_float(r.get("ngamma") if r.get("ngamma") not in (None, "") else r.get("ng"))
        if phi is not None and nc is not None and nq is not None and ng is not None:
            parsed.append((phi, nc, nq, ng))
    if len(parsed) < 2:
        return list(_IS6403_BCF_ROWS)
    parsed.sort(key=lambda item: item[0])
    return parsed


def compute_soil_sbc_sample(
    sample_sbc: Dict[str, Any],
    overburden_rows: Any = None,
    bcf_rows: Any = None,
) -> Dict[str, Any]:
    """Computes IS 6403:1981 & IS 8009-1 soil SBC values dynamically from sample_sbc inputs."""
    sbc = sample_sbc if isinstance(sample_sbc, dict) else {}

    b_val = _parse_float(sbc.get("sbcB"))
    shape = str(sbc.get("sbcShape") or "rectangle").strip().lower()
    l_raw = _parse_float(sbc.get("sbcL"))
    if b_val is not None:
        if shape in ("square", "circle"):
            l_val = b_val
        elif shape == "strip":
            l_val = 100.0 * b_val
        else:
            l_val = l_raw
    else:
        l_val = l_raw

    d_val = _parse_float(sbc.get("sbcD") if sbc.get("sbcD") not in (None, "") else sbc.get("depthFromGL"))
    ds_val = _parse_float(sbc.get("sbcDs")) or 0.0
    gamma_val = _parse_float(sbc.get("sbcGamma"))
    n_val = _parse_float(sbc.get("sbcN") if sbc.get("sbcN") not in (None, "") else sbc.get("fieldNValue"))
    phi_val = _parse_float(sbc.get("sbcPhi"))
    c_val = _parse_float(sbc.get("sbcC"))
    alpha_val = _parse_float(sbc.get("sbcAlpha"))
    fos_val = _parse_float(sbc.get("sbcFos") if sbc.get("sbcFos") not in (None, "") else sbc.get("fos"))
    footing_type = str(sbc.get("sbcFootingType") or "isolated").strip().lower()
    allow_s_mm = 50 if footing_type == "raft" else 25

    gamma_sub = max(0.0, gamma_val - 10.0) if gamma_val is not None else None
    df_val = max(0.0, d_val - ds_val) if d_val is not None else None
    q_val = gamma_sub * df_val if (gamma_sub is not None and df_val is not None) else None

    nr_val = _parse_float(sbc.get("computedNR"))
    if nr_val is None and n_val is not None:
        corr_type = str(sbc.get("sbcCorrectionType") or "none").strip().lower()
        ob_pts = _parse_overburden_points(overburden_rows)
        cf_val = _interp_pts(ob_pts, q_val) if (q_val is not None and len(ob_pts) >= 2) else None
        if corr_type == "overburden":
            nr_val = (n_val * cf_val) if cf_val is not None else n_val
        elif corr_type == "dilatency":
            nr_val = (n_val + 15.0) / 2.0
        elif corr_type == "both":
            nr_val = ((n_val * cf_val + 15.0) / 2.0) if cf_val is not None else (n_val + 15.0) / 2.0
        else:
            nr_val = n_val

    stored_w = _parse_float(sbc.get("computedWPrime") if sbc.get("computedWPrime") not in (None, "") else sbc.get("sbcWPrime"))
    w_prime = stored_w if stored_w is not None else ((0.75 if q_val > 200.0 else 0.5) if q_val is not None else None)

    bcf_table = _parse_bcf_rows(bcf_rows)
    nc_pts = [(r[0], r[1]) for r in bcf_table]
    nq_pts = [(r[0], r[2]) for r in bcf_table]
    ng_pts = [(r[0], r[3]) for r in bcf_table]

    phi_prime = math.degrees(math.atan(0.67 * math.tan(math.radians(phi_val)))) if phi_val is not None else None
    nc = _interp_pts(nc_pts, phi_val) if phi_val is not None else None
    nq = _interp_pts(nq_pts, phi_val) if phi_val is not None else None
    ng = _interp_pts(ng_pts, phi_val) if phi_val is not None else None
    nc_p = _interp_pts(nc_pts, phi_prime) if phi_prime is not None else None
    nq_p = _interp_pts(nq_pts, phi_prime) if phi_prime is not None else None
    ng_p = _interp_pts(ng_pts, phi_prime) if phi_prime is not None else None

    ratio = (b_val / l_val) if (b_val is not None and l_val is not None and l_val > 0) else None
    sc = 1.3 if shape in ("square", "circle") else (1.0 + 0.2 * ratio if ratio is not None else None)
    sq = 1.2 if shape in ("square", "circle") else (1.0 + 0.2 * ratio if ratio is not None else None)
    sg = 0.8 if shape == "square" else (0.6 if shape == "circle" else (1.0 - 0.4 * ratio if ratio is not None else None))

    tan_t = math.tan(math.radians(45.0 + phi_val / 2.0)) if (phi_val is not None and b_val is not None and b_val > 0 and d_val is not None) else None
    dfb_r = (d_val / b_val) if (b_val is not None and b_val > 0 and d_val is not None) else None
    dc = (1.0 + 0.2 * dfb_r * tan_t) if (tan_t is not None and dfb_r is not None) else None
    dq_dg = (1.0 if phi_val <= 10.0 else 1.0 + 0.1 * dfb_r * tan_t) if (tan_t is not None and dfb_r is not None and phi_val is not None) else None
    ic = ((1.0 - alpha_val / 90.0) ** 2) if alpha_val is not None else None
    iq = ic
    ig = ((1.0 - alpha_val / phi_val) ** 2) if (alpha_val is not None and phi_val is not None and phi_val != 0) else None

    regime = None
    if phi_val is not None:
        if phi_val <= 28.0:
            regime = "local"
        elif phi_val >= 36.0:
            regime = "general"
        else:
            regime = "intermediate"

    qd_calc = None
    if all(v is not None for v in (c_val, q_val, gamma_val, b_val, w_prime, nc, nq, ng, nc_p, nq_p, ng_p, sc, sq, sg, dc, dq_dg, ic, iq, ig)):
        qd_local = (
            (2.0 / 3.0) * c_val * nc_p * sc * dc * ic
            + q_val * (nq_p - 1.0) * sq * dq_dg * iq
            + 0.5 * gamma_val * b_val * ng_p * sg * dq_dg * ig * w_prime
        )
        qd_general = (
            c_val * nc * sc * dc * ic
            + q_val * (nq - 1.0) * sq * dq_dg * iq
            + 0.5 * gamma_val * b_val * ng * sg * dq_dg * ig * w_prime
        )
        if regime == "local":
            qd_calc = qd_local
        elif regime == "general":
            qd_calc = qd_general
        else:
            qd_calc = 0.5 * (qd_local + qd_general)

    stored_qs = _parse_float(sbc.get("computedQs"))
    stored_qd = _parse_float(sbc.get("computedQd") if sbc.get("computedQd") not in (None, "") else sbc.get("qd"))

    qd_val = stored_qd if stored_qd is not None else qd_calc
    if qd_val is None and stored_qs is not None and fos_val is not None and fos_val > 0:
        qd_val = stored_qs * fos_val

    qs_val = stored_qs if stored_qs is not None else (qd_val / fos_val if (qd_val is not None and fos_val is not None and fos_val > 0) else None)

    # Part 2: Settlement Criteria (IS:8009-1)
    rigidity = 0.80
    nr_clamped = min(60.0, max(5.0, nr_val)) if nr_val is not None else None
    sf_val = _compute_is8009_sf(nr_clamped, b_val) if (nr_clamped is not None and b_val is not None) else None
    if_val = _compute_is8009_if(d_val, l_val, b_val) if (d_val is not None and l_val is not None and b_val is not None) else None
    si_mm = (sf_val * if_val * rigidity * 1000.0) if (sf_val is not None and if_val is not None) else None
    qa_calc = ((allow_s_mm / si_mm) * 98.1) if (si_mm is not None and si_mm > 0) else None
    stored_qa = _parse_float(sbc.get("computedQa"))
    qa_val = stored_qa if stored_qa is not None else qa_calc

    d_over_sqrt_lb = (d_val / math.sqrt(l_val * b_val)) if (d_val is not None and l_val is not None and b_val is not None and l_val * b_val > 0) else None
    l_over_b = (l_val / b_val) if (l_val is not None and b_val is not None and b_val > 0) else None

    # Cross-reference all LIMS-computed parameters when stored by GeotechSoilSbcDetails
    lims_p = sbc.get("computedSampleParams") if isinstance(sbc.get("computedSampleParams"), dict) else {}

    def _pref(key: str, fallback: Optional[float]) -> Optional[float]:
        v = _parse_float(lims_p.get(key))
        return v if v is not None else fallback

    lims_regime = str(lims_p.get("regime") or "").strip().lower()
    if lims_regime in ("local", "intermediate", "general"):
        regime = lims_regime

    return {
        "b": b_val,
        "l": l_val,
        "d": d_val,
        "df": df_val,
        "shape": shape,
        "footing_type": footing_type,
        "allow_s_mm": allow_s_mm,
        "gamma": gamma_val,
        "gamma_sub": _pref("gammaSub", gamma_sub),
        "q": _pref("q", q_val),
        "w_prime": _pref("wPrime", w_prime),
        "n": n_val,
        "nr": nr_val,
        "phi": phi_val,
        "phi_prime": _pref("phiPrime", phi_prime),
        "c": c_val,
        "alpha": alpha_val,
        "fos": fos_val,
        "regime": regime,
        "nc": _pref("nc", nc),
        "nq": _pref("nq", nq),
        "ng": _pref("ng", ng),
        "nc_p": _pref("nc_p", nc_p),
        "nq_p": _pref("nq_p", nq_p),
        "ng_p": _pref("ng_p", ng_p),
        "sc": _pref("sc", sc),
        "sq": _pref("sq", sq),
        "sg": _pref("sg", sg),
        "dc": _pref("dc", dc),
        "dq": _pref("dq", dq_dg),
        "dg": _pref("dg", dq_dg),
        "ic": _pref("ic", ic),
        "iq": _pref("iq", iq),
        "ig": _pref("ig", ig),
        "qd": qd_val,
        "qs": qs_val,
        "sf": _pref("sf", sf_val),
        "if_val": _pref("ifVal", if_val),
        "rigidity": _pref("rigidity", rigidity),
        "si_mm": _pref("siMm", si_mm),
        "qa": qa_val,
        "d_over_sqrt_lb": _pref("dOverSqrtLB", d_over_sqrt_lb),
        "l_over_b": _pref("lOverB", l_over_b),
    }


def has_pile_recommendation(form_data: Dict[str, Any]) -> bool:
    """Returns True if the report includes a pile foundation recommendation or pile capacity inputs."""
    rec_types = form_data.get("recommendationTypes") or {}
    if isinstance(rec_types, dict) and bool(rec_types.get("pile")):
        return True
    if form_data.get("pileRecommendation") or form_data.get("hasPileRecommendation"):
        return True
    for key in ("pileCapacity", "pileCalculations", "pileDetails", "pileRecommendations"):
        if form_data.get(key):
            return True
    for bh_item in form_data.get("sbcDetails") or []:
        entries = bh_item if isinstance(bh_item, list) else [bh_item]
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            for fkey in ("sbcFootingType", "foundationType", "recommendationType"):
                fval = str(entry.get(fkey) or "").lower()
                if "pile" in fval and "sheet pile" not in fval:
                    return True
    custom_rec = str(form_data.get("recommendations") or "").strip()
    if custom_rec:
        cleaned = re.sub(r"\bsheet\s+piles?\b", "", custom_rec, flags=re.IGNORECASE)
        if re.search(r"\bpiles?\b", cleaned, flags=re.IGNORECASE):
            return True
    return False


def generate_report_pdf(form_data: Dict[str, Any]) -> bytes:
    """
    Generates a PDF report exactly matching:
    '2. Master Copy_Manual Auger (Soil).pdf'
    100% Data-Driven: All borehole layers, N-values, SBC results,
    and lab tests are dynamically rendered from input data.
    """
    buffer = io.BytesIO()

    # Document Template with Portrait and Landscape Templates
    frame_p = Frame(MARGIN, 46, USABLE_P_WIDTH, P_HEIGHT - 92, id="frame_portrait", topPadding=0, bottomPadding=0)
    frame_l = Frame(MARGIN, 44, USABLE_L_WIDTH, L_HEIGHT - 84, id="frame_landscape", topPadding=0, bottomPadding=0)

    template_p = PageTemplate(id="portrait", frames=frame_p, pagesize=(P_WIDTH, P_HEIGHT))
    template_l = PageTemplate(id="landscape", frames=frame_l, pagesize=(L_WIDTH, L_HEIGHT))

    doc = BaseDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=MARGIN,
        rightMargin=MARGIN,
        topMargin=46,
        bottomMargin=46,
    )
    doc.addPageTemplates([template_p, template_l])

    styles = get_styles()
    story = []

    # Extract field data
    report_id = form_data.get("reportId") or form_data.get("report_number") or "EESIPL/2026/01"
    project_name = (
        form_data.get("projectName")
        or form_data.get("project_name")
        or "Geotechnical Investigation"
    )
    location = (
        form_data.get("siteAddress")
        or form_data.get("location")
        or "Site Location"
    )
    location_short = location.split(",")[0].strip() if location else "Site Location"
    client_name = form_data.get("client") or form_data.get("client_name") or "Client"
    client_address = form_data.get("clientAddress") or ""
    survey_date_display = format_report_date(form_data.get("surveyDate") or form_data.get("reportCreatedOn"))
    survey_date_raw = format_report_date(form_data.get("surveyDate") or form_data.get("reportCreatedOn"))
    method_of_boring = form_data.get("methodOfBoring") or "Manual-Augering"

    borehole_logs = form_data.get("boreholeLogs") or []
    sub_soil_data = form_data.get("subSoilProfile") or []
    max_depths = form_data.get("maxDepths") or []
    sbc_details = form_data.get("sbcDetails") or []
    lab_tests = form_data.get("labTestResults") or []
    site_photos = form_data.get("sitePhotos") or []
    latitudes = form_data.get("latitudes") or []
    longitudes = form_data.get("longitudes") or []
    start_dates = form_data.get("startDates") or []
    completion_dates = form_data.get("completionDates") or []
    gwt_values = form_data.get("gwtValues") or form_data.get("gwts") or []
    bh_locations = form_data.get("locations") or []
    bh_structure_types = form_data.get("structureTypes") or []
    overburden_correction_rows = (
        form_data.get("overburdenCorrectionData")
        or form_data.get("overburden_correction_data")
        or []
    )
    bcf_setting_rows = (
        form_data.get("bearingCapacityFactorsData")
        or form_data.get("bearing_capacity_factors_data")
        or []
    )

    def get_bh_start_date(idx: int) -> str:
        if idx < len(start_dates) and start_dates[idx] not in (None, ""):
            val = str(start_dates[idx]).strip()
            if val:
                return format_report_date(val)
        return survey_date_raw

    def get_bh_completion_date(idx: int) -> str:
        if idx < len(completion_dates) and completion_dates[idx] not in (None, ""):
            val = str(completion_dates[idx]).strip()
            if val:
                return format_report_date(val)
        return survey_date_raw

    def get_bh_gwt(idx: int) -> str:
        if idx < len(gwt_values) and gwt_values[idx] not in (None, ""):
            val = str(gwt_values[idx]).strip()
            if val:
                return val
        return "-"

    num_boreholes = max(len(borehole_logs), len(sub_soil_data), len(max_depths), len(sbc_details), 1)

    # -------------------------------------------------------------
    # PAGE 1: COVER PAGE
    # -------------------------------------------------------------
    story.append(Spacer(1, 5))
    story.append(Paragraph(f"Report No: {report_id}", styles["CoverDocId"]))
    story.append(Spacer(1, 26))

    story.append(Paragraph("Geotechnical Investigation", styles["CoverMainTitle"]))
    story.append(Spacer(1, 6))
    story.append(Paragraph("for", styles["CoverFor"]))
    story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            f"“{project_name} at<br/>{location}”.",
            styles["CoverProject"],
        )
    )
    story.append(Spacer(1, 22))

    story.append(Paragraph("Submitted to", styles["CoverSubmittedTo"]))
    story.append(Spacer(1, 8))
    story.append(Paragraph(f"{client_name}", styles["CoverClientName"]))
    story.append(Spacer(1, 6))
    story.append(Paragraph(f"Technical Draft Report– {survey_date_display}", styles["CoverDraftReport"]))
    story.append(Spacer(1, 22))

    story.append(Paragraph("Report by:", styles["CoverReportBy"]))
    logo_file = get_logo_path()
    if logo_file:
        try:
            story.append(Spacer(1, 6))
            story.append(Image(logo_file, width=135, height=76, hAlign="CENTER"))
            story.append(Spacer(1, 6))
        except Exception:
            pass

    story.append(Paragraph(f"{COMPANY_NAME}", styles["CoverCompanyName"]))
    story.append(Spacer(1, 16))

    story.append(Paragraph("<u>Our Services:</u>", styles["CoverServicesHeading"]))
    story.append(Spacer(1, 6))
    story.append(Paragraph(f"{COMPANY_SERVICES}", styles["CoverServicesBody"]))
    story.append(Spacer(1, 10))
    story.append(Paragraph(f"<b>Address:</b> {COMPANY_ADDRESS}", styles["CoverAddress"]))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"{COMPANY_CONTACT}", styles["CoverContact"]))
    story.append(PageBreak())

    # -------------------------------------------------------------
    # PAGE 2: INDEX
    # -------------------------------------------------------------
    story.append(Spacer(1, 40))
    index_header = [
        Paragraph("<b>INDEX</b>", styles["TableCellBoldCenter"]),
        Paragraph("", styles["TableCellBoldCenter"]),
        Paragraph("", styles["TableCellBoldCenter"]),
    ]
    index_cols = [
        Paragraph("<b>Sl. No.</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>Item Description</b>", styles["TableCellBoldLeft"]),
        Paragraph("<b>Page No.</b>", styles["TableHeaderCenter"]),
    ]
    site_layout_flowable = build_site_layout_page_flowable(
        form_data.get("siteLayoutImage") or form_data.get("site_layout_image")
    )
    has_site_layout = site_layout_flowable is not None
    annexure_i_index_label = (
        "<b>Annexure I: Borehole Location Identification &amp; Field Bore log Data</b>"
        if has_site_layout
        else "<b>Annexure I: Field Bore log Data</b>"
    )
    pile_recommended = has_pile_recommendation(form_data)
    annexure_iii_index_label = (
        "<b>Annexure III: Sample calculation for soil SBC &amp; pile capacity</b>"
        if pile_recommended
        else "<b>Annexure III: Sample Calculation for Safe Bearing Capacity</b>"
    )

    decoded_site_photos = build_site_photo_entries(
        form_data.get("sitePhotos") or form_data.get("site_photos") or []
    )
    has_site_photos = len(decoded_site_photos) > 0

    index_rows = [
        index_header,
        index_cols,
        [Paragraph("<b>1</b>", styles["TableCellBoldCenter"]), Paragraph("<b>Introduction</b>", styles["TableCellBoldLeft"]), Paragraph("<b>01</b>", styles["TableCellBoldCenter"])],
        [Paragraph("<b>2</b>", styles["TableCellBoldCenter"]), Paragraph("<b>Site Details</b>", styles["TableCellBoldLeft"]), Paragraph("<b>01</b>", styles["TableCellBoldCenter"])],
        [Paragraph("<b>3</b>", styles["TableCellBoldCenter"]), Paragraph("<b>Scope of Present Work</b>", styles["TableCellBoldLeft"]), Paragraph("<b>01</b>", styles["TableCellBoldCenter"])],
        [Paragraph("<b>4</b>", styles["TableCellBoldCenter"]), Paragraph("<b>Geotechnical Exploration Report</b>", styles["TableCellBoldLeft"]), Paragraph("<b>02</b>", styles["TableCellBoldCenter"])],
        [Paragraph("<b>5</b>", styles["TableCellBoldCenter"]), Paragraph("<b>Sub-Profile Analysis</b>", styles["TableCellBoldLeft"]), Paragraph("<b>05</b>", styles["TableCellBoldCenter"])],
        [Paragraph("<b>6</b>", styles["TableCellBoldCenter"]), Paragraph("<b>Summary of Safe Bearing Capacity</b>", styles["TableCellBoldLeft"]), Paragraph("<b>07</b>", styles["TableCellBoldCenter"])],
        [Paragraph("<b>7</b>", styles["TableCellBoldCenter"]), Paragraph("<b>Recommendations</b>", styles["TableCellBoldLeft"]), Paragraph("<b>08</b>", styles["TableCellBoldCenter"])],
        [Paragraph("<b>8</b>", styles["TableCellBoldCenter"]), Paragraph("<b>Project Closeout</b>", styles["TableCellBoldLeft"]), Paragraph("<b>08</b>", styles["TableCellBoldCenter"])],
        [Paragraph("<b>9</b>", styles["TableCellBoldCenter"]), Paragraph("<b>References</b>", styles["TableCellBoldLeft"]), Paragraph("<b>09</b>", styles["TableCellBoldCenter"])],
        ["", Paragraph(annexure_i_index_label, styles["TableCellBoldLeft"]), Paragraph("<b>10</b>", styles["TableCellBoldCenter"])],
        ["", Paragraph("<b>Annexure II: Summary of Lab Test Results</b>", styles["TableCellBoldLeft"]), Paragraph("<b>16</b>", styles["TableCellBoldCenter"])],
        ["", Paragraph(annexure_iii_index_label, styles["TableCellBoldLeft"]), Paragraph("<b>18</b>", styles["TableCellBoldCenter"])],
    ]
    if has_site_photos:
        index_rows.append(
            ["", Paragraph("<b>Annexure IV: Samples/ Cores &amp; Site Photographs</b>", styles["TableCellBoldLeft"]), Paragraph("<b>21</b>", styles["TableCellBoldCenter"])]
        )

    t_index = Table(index_rows, colWidths=[45, 360, 65])
    t_index.setStyle(
        TableStyle([
            ("SPAN", (0, 0), (2, 0)),
            ("BOX", (0, 0), (-1, -1), 1.2, ORANGE_INDEX_BORDER),
            ("INNERGRID", (0, 0), (-1, -1), 0.6, ORANGE_INDEX_BORDER),
            ("BACKGROUND", (0, 0), (-1, 0), PEACH_LIGHT),
            ("BACKGROUND", (0, 1), (-1, 1), PEACH_LIGHT),
            ("ALIGN", (0, 0), (-1, 0), "CENTER"),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ("LEFTPADDING", (0, 0), (-1, -1), 8),
            ("RIGHTPADDING", (0, 0), (-1, -1), 8),
        ])
    )
    story.append(t_index)
    story.append(PageBreak())

    # -------------------------------------------------------------
    # PAGE 3: 1.0 INTRODUCTION, 2.0 SITE DETAILS, 3.0 SCOPE
    # -------------------------------------------------------------
    story.append(Paragraph("1.0   INTRODUCTION", styles["SectionHeading"]))
    intro_p1 = (
        f"<b>{client_name}</b> {client_address} entrusted Geotechnical investigation work to "
        f"<b>M/s. Edge2 Engineering Solutions India Private Limited</b> for the proposed Geotechnical Investigation for "
        f"“<b>{project_name} at {location}</b>”. The purpose of this investigation is to determine the surface conditions, "
        f"subsurface conditions, groundwater table levels and collect representative soil/rock and water samples for testing "
        f"of physical and mechanical properties. Based on this field and laboratory test results, the properties of soil available "
        f"at site are concluded. This report includes all relevant field and laboratory test data, as well as the conclusions derived from their analysis."
    )
    story.append(Paragraph(intro_p1, styles["BodyJustified"]))
    story.append(Spacer(1, 4))

    story.append(Paragraph("2.0   SITE DETAILS", styles["SectionHeading"]))
    story.append(Paragraph("The site information observed during the investigation are summarized below for reference.", styles["BodyJustified"]))
    story.append(Paragraph("2.1 Details of Boreholes:", styles["SubSectionHeading"]))

    bh_headers = [
        [
            Paragraph("<b>S. No</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Borehole<br/>No.</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Type of Structure/<br/>Location</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>*Borehole R.L<br/>(m)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Max. Depth of<br/>Exploration (m)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Coordinates</b>", styles["TableHeaderCenter"]),
            "",
            Paragraph("<b>Start Date</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Completion Date</b>", styles["TableHeaderCenter"]),
        ],
        [
            "", "", "", "", "",
            Paragraph("<b>Latitude<br/>(&deg;)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Longitude<br/>(&deg;)</b>", styles["TableHeaderCenter"]),
            "", "",
        ],
    ]

    bh_table_data = list(bh_headers)
    for i in range(num_boreholes):
        bh_name = f"BH-{str(i + 1).zfill(2)}"

        # Dynamic max depth
        dep_val = None
        if i < len(max_depths) and max_depths[i] not in (None, "", "-"):
            try:
                dep_val = float(max_depths[i])
            except (ValueError, TypeError):
                pass
        if dep_val is None and i < len(borehole_logs) and borehole_logs[i]:
            try:
                dep_val = float(borehole_logs[i][-1].get("toDepth") or borehole_logs[i][-1].get("depth") or 0.0)
            except (ValueError, TypeError):
                pass
        if dep_val is None:
            dep_val = 3.0

        depth_str = f"{dep_val:.2f}"
        bh_struct_val = (
            str(bh_structure_types[i]).strip()
            if i < len(bh_structure_types) and bh_structure_types[i] not in (None, "")
            else ""
        )
        bh_loc_val = (
            str(bh_locations[i]).strip()
            if i < len(bh_locations) and bh_locations[i] not in (None, "")
            else ""
        )
        if bh_struct_val and bh_loc_val:
            struc_label = (
                escape(bh_struct_val)
                if bh_loc_val.lower() == bh_struct_val.lower()
                else f"{escape(bh_struct_val)} / {escape(bh_loc_val)}"
            )
        elif bh_struct_val or bh_loc_val:
            struc_label = escape(bh_struct_val or bh_loc_val)
        else:
            struc_label = f"{escape(project_name)} / {escape(location_short)}"
        struc_cell = Paragraph(struc_label, styles["TableCellCenter"])
        lat_val = str(latitudes[i]) if i < len(latitudes) and latitudes[i] not in (None, "") else "-"
        lon_val = str(longitudes[i]) if i < len(longitudes) and longitudes[i] not in (None, "") else "-"

        bh_table_data.append([
            Paragraph(str(i + 1), styles["TableCellCenter"]),
            Paragraph(f"<b>{bh_name}</b>", styles["TableCellBoldCenter"]),
            struc_cell,
            Paragraph("100.00", styles["TableCellCenter"]),
            Paragraph(depth_str, styles["TableCellCenter"]),
            Paragraph(lat_val, styles["TableCellCenter"]),
            Paragraph(lon_val, styles["TableCellCenter"]),
            Paragraph(escape(get_bh_start_date(i)), styles["TableCellCenter"]),
            Paragraph(escape(get_bh_completion_date(i)), styles["TableCellCenter"]),
        ])

    t_bh_summary = Table(bh_table_data, colWidths=[28, 48, 115, 62, 70, 48, 48, 52, 52])
    t_bh_summary_style = [
        ("SPAN", (0, 0), (0, 1)),
        ("SPAN", (1, 0), (1, 1)),
        ("SPAN", (2, 0), (2, 1)),
        ("SPAN", (3, 0), (3, 1)),
        ("SPAN", (4, 0), (4, 1)),
        ("SPAN", (5, 0), (6, 0)),
        ("SPAN", (7, 0), (7, 1)),
        ("SPAN", (8, 0), (8, 1)),
        ("BACKGROUND", (0, 0), (-1, 1), PEACH_LIGHT),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]
    t_bh_summary.setStyle(TableStyle(t_bh_summary_style))
    story.append(t_bh_summary)
    story.append(Paragraph("<font size=7 color='#4b5563'><i>* Borehole R.L values are assumed as 100.000 m.</i></font>", styles["BodyJustified"]))
    story.append(Spacer(1, 4))

    story.append(Paragraph("3.0   SCOPE OF PRESENT WORK", styles["SectionHeading"]))
    story.append(Paragraph(f"As per client requirement, {num_boreholes} No's of boreholes were proposed for soil investigation.", styles["BodyJustified"]))
    story.append(Paragraph("To achieve the above objectives, the scope includes the following:", styles["BodyJustified"]))
    story.append(Paragraph("&bull;&nbsp;&nbsp;Mobilization of equipment to site and demobilization of the same on completion of work.", styles["BulletItem"]))
    story.append(Paragraph(f"&bull;&nbsp;&nbsp;Drilling {num_boreholes} no. of boreholes as per client requirement.", styles["BulletItem"]))
    story.append(Paragraph("&bull;&nbsp;&nbsp;Conducting standard penetration test at 1.0/1.5 m depth intervals.", styles["BulletItem"]))
    story.append(Paragraph("&bull;&nbsp;&nbsp;Collecting disturbed and undisturbed soil samples wherever possible.", styles["BulletItem"]))
    story.append(Paragraph("&bull;&nbsp;&nbsp;Observation of the water table, location coordinates.", styles["BulletItem"]))
    story.append(Paragraph("&bull;&nbsp;&nbsp;To ascertain the sub-soil strata and ground topography.", styles["BulletItem"]))
    story.append(Paragraph("&bull;&nbsp;&nbsp;Carry out laboratory testing on collected samples.", styles["BulletItem"]))
    story.append(Paragraph("&bull;&nbsp;&nbsp;To arrive at safe bearing capacity.", styles["BulletItem"]))
    story.append(Paragraph("&bull;&nbsp;&nbsp;To recommend any risks mitigations for foundation system.", styles["BulletItem"]))
    story.append(PageBreak())

    # -------------------------------------------------------------
    # PAGE 4: 4.0 GEOTECHNICAL EXPLORATION REPORT
    # -------------------------------------------------------------
    story.append(Paragraph("4.0   GEOTECHNICAL EXPLORATION REPORT", styles["SectionHeading"]))
    story.append(Paragraph("4.1 Field Investigation", styles["SubSectionHeading"]))
    story.append(
        Paragraph(
            f"Geotechnical investigation was conducted to obtain subsurface stratification for “<b>{project_name} at {location}</b>” "
            f"and to collect soil, rock and ground water samples for laboratory testing to arrive at geotechnical design parameters.",
            styles["BodyJustified"],
        )
    )
    story.append(
        Paragraph(
            f"<b>Erecting and setting up of boring rig:</b> at each borehole location, as per the Client's location plan, "
            f"<b>{method_of_boring}</b> with wash boring system is shifted, assembled and erected.",
            styles["BodyJustified"],
        )
    )
    story.append(
        Paragraph(
            f"<b>Boring in Overburden:</b> Boring is done in accordance with IS 1892- 2021 using {method_of_boring} method. "
            f"Boring is commenced by driving a PX casing in the upper strata of the borehole. Boring is carried out in soil using "
            f"6” diameter core barrel up to the top of the hard surface. Diameter of the borehole in soil is 150mm. PX casing is lowered "
            f"in overburden as boring is progressed. Advancement of borehole in soil is done by removing soil with help of water circulation "
            f"under rotary action of the Core barrel. Boring in all types of soil is continued till the hard stratum is met with. Standard penetration tests are conducted at a vertical interval of 1.50m.",
            styles["BodyJustified"],
        )
    )
    story.append(
        Paragraph(
            "<b>In –Situ Tests in Overburden:</b> Standard Penetration Tests are conducted in overburden. Disturbed soil samples are collected "
            "through split spoon sampler of SPT to determine the index properties from laboratory tests.",
            styles["BodyJustified"],
        )
    )
    story.append(
        Paragraph(
            "<b>Standard Penetration Test:</b> SPT was conducted 1 m below ground level and was carried out at intervals of 1.5 m and at any "
            "change of material. Standard split spoon sampler attached to lower end of drill rods was driven in the boreholes by means of standard "
            "hammer of 63.50 kg falling freely from a height of 75 cm. The sampler was driven 45 cm as per specifications and number of blows required for each 15 cm penetration was recorded.",
            styles["BodyJustified"],
        )
    )
    story.append(
        Paragraph(
            "The number of blows for the first 15 cm penetration was not considered as it is taken as seating drive. The number of blows for next 30 cm penetration "
            "was designated as SPT 'N' value. Wherever the total penetration was less than 45 cm, the number of blows & the depth penetrated is incorporated in respective bore logs.",
            styles["BodyJustified"],
        )
    )
    story.append(
        Paragraph(
            "Disturbed Soil samples obtained from standard split spoon sampler were collected in polythene bags of suitable size. These samples were properly sealed, "
            "labelled, recorded and carefully transported to laboratory for testing. Based on SPT N values soil is classified for its denseness/consistency.",
            styles["BodyJustified"],
        )
    )
    non_gwt_tokens = ("", "-", "not encountered", "not found", "nil", "none", "na", "n/a")
    encountered_gwts = []
    for idx_g in range(num_boreholes):
        g_val = get_bh_gwt(idx_g)
        if g_val.lower() not in non_gwt_tokens:
            try:
                float(g_val)
                formatted_g = f"{g_val} m"
            except ValueError:
                formatted_g = g_val
            encountered_gwts.append(f"BH-{str(idx_g + 1).zfill(2)}: {escape(formatted_g)}")

    raw_gwt = (form_data.get("groundWaterTable") or "").strip()
    if encountered_gwts:
        gwt_sentence = f"Ground water table was encountered at {', '.join(encountered_gwts)} below existing ground level."
    elif not raw_gwt or raw_gwt.lower() in non_gwt_tokens:
        gwt_sentence = "Ground water table was not encountered in any of the boreholes during the sampling activity."
    else:
        gwt_sentence = escape(raw_gwt)

    story.append(Spacer(1, 4))

    story.append(Paragraph("4.2 Laboratory Investigation", styles["SubSectionHeading"]))
    story.append(Paragraph("Collected soil/rock samples were transported to laboratory for further testing.<br/>Following laboratory tests were performed on collected samples:", styles["BodyJustified"]))

    def _has_lab_value(val: Any) -> bool:
        if val is None or isinstance(val, bool):
            return False
        if isinstance(val, str):
            return val.strip().lower() not in ("", "-", "na", "n/a", "null", "none")
        if isinstance(val, (int, float)):
            return True
        if isinstance(val, dict):
            return any(_has_lab_value(v) for v in val.values())
        if isinstance(val, list):
            return any(_has_lab_value(v) for v in val)
        return False

    flat_lab_entries = [
        entry
        for bh_entries in (lab_tests or [])
        if isinstance(bh_entries, list)
        for entry in bh_entries
        if isinstance(entry, dict)
    ]
    direct_shear_results = form_data.get("directShearResults") or []
    chemical_analysis = form_data.get("chemicalAnalysis") or []
    point_load_strength = form_data.get("pointLoadStrength") or []
    point_load_strength_lump = form_data.get("pointLoadStrengthLump") or []

    has_wc = any(_has_lab_value(e.get("moistureContent")) for e in flat_lab_entries)
    has_sg = any(
        _has_lab_value(e.get("specificGravity")) or _has_lab_value(e.get("specificGravityTrials"))
        for e in flat_lab_entries
    )
    has_gsa = any(
        _has_lab_value((e.get("grainSizeDistribution") or {}).get("gravel"))
        or _has_lab_value((e.get("grainSizeDistribution") or {}).get("sand"))
        or _has_lab_value((e.get("grainSizeDistribution") or {}).get("siltAndClay"))
        or _has_lab_value(e.get("sieveData"))
        for e in flat_lab_entries
    )
    has_atterberg = any(
        _has_lab_value((e.get("atterbergLimits") or {}).get("liquidLimit"))
        or _has_lab_value((e.get("atterbergLimits") or {}).get("plasticLimit"))
        or _has_lab_value((e.get("atterbergLimits") or {}).get("plasticityIndex"))
        or _has_lab_value(e.get("atterbergData"))
        for e in flat_lab_entries
    )
    has_shrinkage = any(
        _has_lab_value(e.get("shrinkageLimit"))
        or _has_lab_value(e.get("shrinkageRatio"))
        or _has_lab_value(e.get("shrinkageData"))
        for e in flat_lab_entries
    )
    has_light_comp = any(_has_lab_value(e.get("lightCompaction")) for e in flat_lab_entries)
    has_heavy_comp = any(_has_lab_value(e.get("heavyCompaction")) for e in flat_lab_entries)
    has_density = any(
        _has_lab_value(e.get("bulkDensity")) or _has_lab_value(e.get("dryDensity"))
        for e in flat_lab_entries
    )
    has_direct_shear = any(
        isinstance(s, dict)
        and (
            _has_lab_value(s.get("cValue"))
            or _has_lab_value(s.get("phiValue"))
            or _has_lab_value(s.get("stressReadings"))
        )
        for bh_ds in direct_shear_results
        if isinstance(bh_ds, list)
        for s in bh_ds
    )
    has_lab_cbr = any(_has_lab_value(e.get("labCbr")) for e in flat_lab_entries)
    has_field_cbr = any(_has_lab_value(e.get("fieldCbr")) for e in flat_lab_entries)
    has_fsi = any(
        _has_lab_value(e.get("freeSwellIndex")) or _has_lab_value(e.get("freeSwellIndexTrials"))
        for e in flat_lab_entries
    )
    has_chemical = any(
        isinstance(c, dict)
        and (
            _has_lab_value(c.get("phValue"))
            or _has_lab_value(c.get("sulphates"))
            or _has_lab_value(c.get("chlorides"))
        )
        for c in chemical_analysis
    )
    has_point_load = any(
        _has_lab_value(e.get("pointLoadIndex")) for e in flat_lab_entries
    ) or any(
        isinstance(item, dict) and _has_lab_value(item.get("readings"))
        for group in (point_load_strength, point_load_strength_lump)
        for bh_pl in group
        if isinstance(bh_pl, list)
        for item in bh_pl
    )
    has_ucs = any(_has_lab_value(e.get("ucs")) for e in flat_lab_entries)

    soil_tests = []
    if has_wc:
        soil_tests.append(("Water Content (WC)", "IS 2720-Part 2-1973"))
    if has_sg:
        soil_tests.append(("Specific Gravity (G)", "IS 2720 (Part 3/Sec 1): 1980"))
    if has_gsa:
        soil_tests.append(("Grain Size Analysis (GSA)", "IS:2720-Part-4-1985"))
    if has_atterberg:
        soil_tests.append(("Atterberg limits:<br/>Liquid Limit &amp; Plastic Limit (LL&amp;PL)", "IS:2720-Part-5-1985"))
    if has_shrinkage:
        soil_tests.append(("Shrinkage Limit (SL)", "IS 2720-Part 6-1972"))
    if has_light_comp:
        soil_tests.append(("Light Compaction (Standard Proctor)", "IS 2720-Part 7-1980"))
    if has_heavy_comp:
        soil_tests.append(("Heavy Compaction (Modified Proctor)", "IS 2720-Part 8-1983"))
    if has_density:
        soil_tests.append(("Bulk Density / Dry Density", "IS 2720-Part 29-1975"))
    if has_direct_shear:
        soil_tests.append(("Direct Shear Test (C &amp; &phi;)", "IS 2720-Part 13-1986"))
    if has_lab_cbr:
        soil_tests.append(("Laboratory CBR", "IS 2720-Part 16-1987"))
    if has_field_cbr:
        soil_tests.append(("Field CBR", "IS 2720-Part 31-1990"))
    if has_fsi:
        soil_tests.append(("Free Swell Index (FSI)", "IS 2720-Part 40-1977"))
    if has_chemical:
        soil_tests.append(("Chemical Analysis (pH, Sulphates, Chlorides)", "IS 2720 (Part 26): 1987 &amp; (Part 27): 1977"))

    rock_tests = []
    if has_point_load:
        rock_tests.append(("Point Load Strength Index", "IS 8764: 1998"))
    if has_ucs:
        rock_tests.append(("Unconfined Compressive Strength (UCS)", "IS 9143: 1979"))

    if not soil_tests and not rock_tests:
        soil_tests = [
            ("Water Content (WC)", "IS 2720-Part 2-1973"),
            ("Grain Size Analysis (GSA)", "IS:2720-Part-4-1985"),
            ("Atterberg limits:<br/>Liquid Limit &amp; Plastic Limit (LL&amp;PL)", "IS:2720-Part-5-1985"),
        ]

    lab_is_data = [
        [Paragraph("<b>Sl. No.</b>", styles["TableHeaderCenter"]), Paragraph("<b>Tests</b>", styles["TableHeaderCenter"]), Paragraph("<b>Referenced IS Codes</b>", styles["TableHeaderCenter"])],
    ]
    lab_is_style = [
        ("BACKGROUND", (0, 0), (-1, 0), PEACH_LIGHT),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]

    if soil_tests:
        soil_hdr_row = len(lab_is_data)
        lab_is_data.append([Paragraph("<b>Soil</b>", styles["TableCellBoldCenter"]), "", ""])
        lab_is_style.append(("SPAN", (0, soil_hdr_row), (2, soil_hdr_row)))
        lab_is_style.append(("BACKGROUND", (0, soil_hdr_row), (-1, soil_hdr_row), GRAY_BG))
        for idx, (test_label, is_code) in enumerate(soil_tests, start=1):
            lab_is_data.append([
                Paragraph(str(idx), styles["TableCellCenter"]),
                Paragraph(test_label, styles["TableCellCenter"]),
                Paragraph(is_code, styles["TableCellCenter"]),
            ])

    if rock_tests:
        rock_hdr_row = len(lab_is_data)
        lab_is_data.append([Paragraph("<b>Rock</b>", styles["TableCellBoldCenter"]), "", ""])
        lab_is_style.append(("SPAN", (0, rock_hdr_row), (2, rock_hdr_row)))
        lab_is_style.append(("BACKGROUND", (0, rock_hdr_row), (-1, rock_hdr_row), GRAY_BG))
        for idx, (test_label, is_code) in enumerate(rock_tests, start=1):
            lab_is_data.append([
                Paragraph(str(idx), styles["TableCellCenter"]),
                Paragraph(test_label, styles["TableCellCenter"]),
                Paragraph(is_code, styles["TableCellCenter"]),
            ])

    t_lab_is = Table(lab_is_data, colWidths=[55, 230, 180])
    t_lab_is.setStyle(TableStyle(lab_is_style))
    story.append(t_lab_is)
    story.append(Paragraph("<font size=7 color='#4b5563'><i>*All test results have been compiled and are presented in the Annexure-II of this report.</i></font>", styles["BodyJustified"]))
    story.append(Spacer(1, 4))
    story.append(
        Paragraph(
            f"<b>Water Level Observation:</b> The depth of ground water table (G.W.T) was checked/ measured in all {num_boreholes} bore holes. "
            f"<b>{gwt_sentence}</b>",
            styles["BodyJustified"],
        )
    )
    story.append(PageBreak())

    # -------------------------------------------------------------
    # PAGE 5 & 6: 5.0 SUB-PROFILE ANALYSIS (100% DATA-DRIVEN)
    # -------------------------------------------------------------
    story.append(Paragraph("5.0   SUB-PROFILE ANALYSIS:", styles["SectionHeading"]))

    for i in range(num_boreholes):
        bh_label = f"BH- {str(i + 1).zfill(2)}"
        bh_sub = sub_soil_data[i] if i < len(sub_soil_data) else []
        bh_log = borehole_logs[i] if i < len(borehole_logs) else []

        sub_rows = [
            [
                Paragraph(f"<b>Borehole No: {bh_label}</b>", styles["TableCellBoldLeft"]),
                "", "", "",
                Paragraph(f"<b>Location: {location_short}</b>", styles["TableCellBoldLeft"]),
                "", "", "",
            ],
            [
                Paragraph("<b>S.No</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Depth (m)</b>", styles["TableHeaderCenter"]),
                "",
                Paragraph("<b>Layer Thickness<br/>(m)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Strata<br/>Description</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>N<br/>Value</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>CR%</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>RQD%</b>", styles["TableHeaderCenter"]),
            ],
            [
                "", Paragraph("<b>From</b>", styles["TableHeaderCenter"]), Paragraph("<b>To</b>", styles["TableHeaderCenter"]),
                "", "", "", "", "",
            ],
        ]

        # Check if subSoilProfile has actual valid data
        has_valid_sub = any(
            isinstance(r, dict) and any(r.get(k) not in (None, "", "-") for k in ["depth", "description", "strataDescription", "fromDepth", "toDepth"])
            for r in bh_sub
        )

        rows_to_render = []
        if has_valid_sub:
            for s_idx, r in enumerate(bh_sub):
                d_val = str(r.get("depth", ""))
                from_d, to_d = "0.00", "1.50"
                if "-" in d_val:
                    parts = d_val.replace("m", "").split("-")
                    from_d, to_d = parts[0].strip(), parts[1].strip()
                elif r.get("fromDepth") is not None and r.get("toDepth") is not None:
                    from_d = str(r.get("fromDepth"))
                    to_d = str(r.get("toDepth"))
                try:
                    thick = f"{(float(to_d) - float(from_d)):.2f}"
                except Exception:
                    thick = "-"
                desc = r.get("description") or r.get("strataDescription") or r.get("strata") or r.get("soilType") or "Soil"
                n_val = compute_n_value(r, method_of_boring)
                cr = str(r.get("cr") or r.get("coreRecovery") or "-")
                rqd = str(r.get("rqd") or "-")
                rows_to_render.append((str(s_idx + 1), from_d, to_d, thick, desc, n_val, cr, rqd))
        elif bh_log:
            # Fall back to borehole logs (ensures all depth intervals appear!)
            for s_idx, r in enumerate(bh_log):
                prev_to = bh_log[s_idx - 1].get("toDepth") or bh_log[s_idx - 1].get("depth") if s_idx > 0 else 0.0
                try:
                    from_d = f"{float(r.get('fromDepth') or prev_to or 0.0):.2f}"
                except Exception:
                    from_d = str(r.get("fromDepth") or "0.00")
                try:
                    to_d = f"{float(r.get('toDepth') or r.get('depth') or 0.0):.2f}"
                except Exception:
                    to_d = str(r.get("toDepth") or r.get("depth") or "-")
                try:
                    thick = f"{(float(to_d) - float(from_d)):.2f}"
                except Exception:
                    thick = "-"
                desc = r.get("soilType") or r.get("description") or "Soil"
                n_val = compute_n_value(r, method_of_boring)
                cr = str(r.get("coreRecovery") or r.get("cr") or "-")
                rqd = str(r.get("rqd") or "-")
                rows_to_render.append((str(s_idx + 1), from_d, to_d, thick, desc, n_val, cr, rqd))
        else:
            rows_to_render.append(("1", "0.00", "1.50", "1.50", "Soil", "-", "-", "-"))

        for s_no, f_d, t_d, l_th, s_desc, n_val, cr, rqd in rows_to_render:
            sub_rows.append([
                Paragraph(s_no, styles["TableCellCenter"]),
                Paragraph(f_d, styles["TableCellCenter"]),
                Paragraph(t_d, styles["TableCellCenter"]),
                Paragraph(l_th, styles["TableCellCenter"]),
                Paragraph(s_desc, styles["TableCellCenter"]),
                Paragraph(n_val, styles["TableCellCenter"]),
                Paragraph(cr, styles["TableCellCenter"]),
                Paragraph(rqd, styles["TableCellCenter"]),
            ])

        t_sub_p = Table(sub_rows, colWidths=[36, 45, 45, 80, 140, 48, 40, 40])
        t_sub_p.setStyle(
            TableStyle([
                ("SPAN", (0, 0), (3, 0)),
                ("SPAN", (4, 0), (-1, 0)),
                ("SPAN", (0, 1), (0, 2)),
                ("SPAN", (1, 1), (2, 1)),
                ("SPAN", (3, 1), (3, 2)),
                ("SPAN", (4, 1), (4, 2)),
                ("SPAN", (5, 1), (5, 2)),
                ("SPAN", (6, 1), (6, 2)),
                ("SPAN", (7, 1), (7, 2)),
                ("BACKGROUND", (0, 0), (-1, 0), PEACH_HEADER),
                ("BACKGROUND", (0, 1), (-1, 2), PEACH_LIGHT),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ])
        )
        story.append(t_sub_p)
        story.append(Spacer(1, 14))

        # Put 2 borehole tables per page cleanly
        if i % 2 == 1 and i < num_boreholes - 1:
            story.append(PageBreak())

    story.append(PageBreak())

    # -------------------------------------------------------------
    # PAGE 7: 6.0 SUMMARY OF SAFE BEARING CAPACITY (100% DYNAMIC)
    # -------------------------------------------------------------
    story.append(Paragraph("6.0   SUMMARY OF SAFE BEARING CAPACITY:", styles["SectionHeading"]))
    story.append(
        Paragraph(
            f"&gt; This design report has been prepared to assess the ground conditions for its suitability for "
            f"“<b>{escape(project_name)} at {escape(location)}</b>”. Based on the evaluation of ground conditions, the following technical recommendations have been arrived.",
            styles["BodyJustified"],
        )
    )
    story.append(Spacer(1, 4))
    story.append(Paragraph("6.1 Foundation Type: Isolated (Open) Foundation", styles["SubSectionHeading"]))

    def _fmt_dim_num(val: float) -> str:
        rounded = round(val, 2)
        if abs(rounded * 10 - round(rounded * 10)) < 1e-6:
            return f"{rounded:.1f}"
        return f"{rounded:.2f}".rstrip("0")

    def _fmt_depth_num(val: float) -> str:
        rounded = round(val, 2)
        if abs(rounded * 10 - round(rounded * 10)) < 1e-6:
            return f"{rounded:.1f}"
        return f"{rounded:.2f}"

    def _extract_sbc_dims(entry: Dict[str, Any]) -> tuple:
        b_val = None
        for k in ("sbcB", "widthB", "width"):
            v = _parse_float(entry.get(k))
            if v is not None and v > 0:
                b_val = v
                break
        l_raw = None
        for k in ("sbcL", "lengthL", "footingLength"):
            v = _parse_float(entry.get(k))
            if v is not None and v > 0:
                l_raw = v
                break
        shape = str(entry.get("sbcShape") or entry.get("shapeOfFooting") or "").strip().lower()
        if b_val is not None:
            if shape in ("square", "circle"):
                l_val = b_val
            elif shape == "strip":
                l_val = l_raw if l_raw is not None else 100.0 * b_val
            else:
                l_val = l_raw if l_raw is not None else b_val
        elif l_raw is not None:
            b_val = l_raw
            l_val = l_raw
        else:
            b_val = 2.0
            l_val = 2.0
        return (round(l_val, 2), round(b_val, 2))

    def _is_rock_sbc_entry(entry: Dict[str, Any], strata_str: str = "") -> bool:
        ft = str(entry.get("foundationType") or "").strip().lower()
        if ft == "rock":
            return True
        if ft == "soil":
            return False
        rock_keys = ("rockType", "rockTypeNj", "qc", "pli", "rmrUCS", "coreLength", "depthTop", "depthBottom")
        soil_keys = ("sbcB", "sbcL", "sbcD", "sbcN", "sbcPhi", "sbcC", "sbcShape")
        has_rock_keys = any(entry.get(k) not in (None, "", "-") for k in rock_keys)
        has_soil_keys = any(entry.get(k) not in (None, "", "-") for k in soil_keys)
        if has_rock_keys and not has_soil_keys:
            return True
        s_low = str(strata_str or "").strip().lower()
        if "rock" in s_low and "sdwr" not in s_low and "disintegrated" not in s_low:
            has_n = entry.get("sbcN") not in (None, "", "-") or entry.get("fieldNValue") not in (None, "", "-")
            has_qa = entry.get("computedQa") not in (None, "", "-") or entry.get("allowableBearingCapacity") not in (None, "", "-")
            if not has_n and not has_qa:
                return True
        return False

    def _compute_rock_sbc_fallback(entry: Dict[str, Any]) -> tuple:
        use_pli = bool(entry.get("usePli"))
        qc_val = (
            22.0 * (_parse_float(entry.get("pli")) or 0.0)
            if use_pli
            else (_parse_float(entry.get("qc")) or 0.0)
        )
        if qc_val <= 0:
            return (None, None)
        nj = _parse_float(entry.get("rockTypeNj")) or 0.4
        cw = _parse_float(entry.get("cw")) or 0.5
        cj = _parse_float(entry.get("cj")) or 0.5
        qs_knm2 = qc_val * nj * cw * cj * 1000.0
        design_sbp = math.floor((qs_knm2 * 0.85) / 10.0) * 10.0
        return (design_sbp, design_sbp)

    def _get_bh_structure_desc(bh_idx: int, entry: Optional[Dict[str, Any]] = None) -> str:
        bh_struct_val = (
            str(bh_structure_types[bh_idx]).strip()
            if bh_idx < len(bh_structure_types) and bh_structure_types[bh_idx] not in (None, "")
            else ""
        )
        bh_loc_val = (
            str(bh_locations[bh_idx]).strip()
            if bh_idx < len(bh_locations) and bh_locations[bh_idx] not in (None, "")
            else ""
        )
        if not bh_struct_val and isinstance(entry, dict):
            bh_struct_val = str(entry.get("structure") or entry.get("sbcStructure") or "").strip()
        if not bh_loc_val and isinstance(entry, dict):
            bh_loc_val = str(entry.get("chainage") or entry.get("sbcLocation") or "").strip()
        if bh_struct_val and bh_loc_val:
            return (
                escape(bh_struct_val)
                if bh_loc_val.lower() == bh_struct_val.lower()
                else f"{escape(bh_struct_val)}<br/>{escape(bh_loc_val)}"
            )
        return escape(bh_struct_val or bh_loc_val)

    valid_entry_keys = (
        "sbcD", "df", "depthFromGL", "depth", "depthTop",
        "computedQs", "computedQa", "computedRecommendedSbc",
        "sbc", "qc", "pli", "sbcB", "widthB", "width",
    )

    # Collect all valid SBC entries across boreholes, grouped by (is_rock, L, B)
    # group_map[(is_rock, l_val, b_val)][bh_idx] = [entry_record, ...]
    group_map: Dict[tuple, Dict[int, List[Dict[str, Any]]]] = {}
    any_valid_sbc_entry = False

    for bh_idx in range(num_boreholes):
        bh_log = borehole_logs[bh_idx] if bh_idx < len(borehole_logs) else []
        bh_sbc_list = []
        if bh_idx < len(sbc_details):
            item = sbc_details[bh_idx]
            if isinstance(item, list):
                bh_sbc_list = item
            elif isinstance(item, dict):
                bh_sbc_list = [item]

        # Resolve Borehole R.L. (first valid boreholeRL on this borehole, else 100.0)
        bh_rl_default = 100.0
        for raw_e in bh_sbc_list:
            if isinstance(raw_e, dict):
                parsed_rl = _parse_float(raw_e.get("boreholeRL") or raw_e.get("groundLevelRL"))
                if parsed_rl is not None:
                    bh_rl_default = parsed_rl
                    break

        valid_entries = [
            e for e in bh_sbc_list
            if isinstance(e, dict) and any(e.get(k) not in (None, "", "-") for k in valid_entry_keys)
        ]

        if valid_entries:
            any_valid_sbc_entry = True
            for e_idx, e in enumerate(valid_entries):
                df_val = None
                for k in ("sbcD", "df", "depthFromGL", "depth", "depthTop"):
                    v = _parse_float(e.get(k))
                    if v is not None:
                        df_val = v
                        break
                if df_val is None:
                    df_val = 2.0 + e_idx * 0.5

                entry_rl = _parse_float(e.get("boreholeRL") or e.get("groundLevelRL"))
                bh_rl = entry_rl if entry_rl is not None else bh_rl_default

                strata_raw = e.get("strata") or get_strata_at_depth(bh_log, df_val)
                is_rock = _is_rock_sbc_entry(e, strata_raw)
                if is_rock and (not strata_raw or strata_raw.strip().lower() == "soil"):
                    strata_raw = e.get("rockType") or "Rock"

                l_val, b_val = _extract_sbc_dims(e)
                gkey = (is_rock, l_val, b_val)
                group_map.setdefault(gkey, {}).setdefault(bh_idx, []).append({
                    "entry": e,
                    "df_val": df_val,
                    "bh_rl": bh_rl,
                    "strata_raw": str(strata_raw or "-").strip(),
                })

    # Fallback placeholder rows if no SBC entries were entered anywhere (draft report)
    if not any_valid_sbc_entry:
        fallback_key = (False, 2.0, 2.0)
        group_map[fallback_key] = {}
        for bh_idx in range(num_boreholes):
            bh_log = borehole_logs[bh_idx] if bh_idx < len(borehole_logs) else []
            group_map[fallback_key][bh_idx] = [
                {
                    "entry": {"sbcD": "2.5", "sbcN": "50"},
                    "df_val": 2.5,
                    "bh_rl": 100.0,
                    "strata_raw": get_strata_at_depth(bh_log, 2.5),
                },
                {
                    "entry": {"sbcD": "3.0", "sbcN": "50"},
                    "df_val": 3.0,
                    "bh_rl": 100.0,
                    "strata_raw": get_strata_at_depth(bh_log, 3.0),
                },
            ]

    # Order groups: Soil tables first (ascending L, B), then Rock tables (ascending L, B)
    ordered_group_keys = sorted(group_map.keys(), key=lambda k: (1 if k[0] else 0, k[1], k[2]))

    considered_dim_labels: List[str] = []

    for grp_idx, gkey in enumerate(ordered_group_keys):
        is_rock_group, l_dim, b_dim = gkey
        dim_label_html = f"{_fmt_dim_num(l_dim)} m &times; {_fmt_dim_num(b_dim)} m"
        if dim_label_html not in considered_dim_labels:
            considered_dim_labels.append(dim_label_html)

        if grp_idx > 0:
            story.append(Spacer(1, 10))
        story.append(
            Paragraph(
                f"<b>Foundation Dimensions (L x B): {dim_label_html}</b>",
                styles["TableSubHeading"],
            )
        )

        bh_entries_map = group_map[gkey]

        # Detect allowable settlement (25 mm isolated, 50 mm raft) for this soil group
        allow_settlement_mm = 25
        if not is_rock_group:
            for bh_recs in bh_entries_map.values():
                for rec in bh_recs:
                    if str(rec["entry"].get("sbcFootingType") or "").strip().lower() == "raft":
                        allow_settlement_mm = 50
                        break
                if allow_settlement_mm == 50:
                    break

        if is_rock_group:
            table_headers = [
                Paragraph("<b>S. No</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Type of Structure/<br/>Location</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Borehole<br/>No.</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Depth of Foundation<br/>(from E.G.L.) (m)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>R.L. of Foundation<br/>(from E.G.L.) (m)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Strata Description</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>SBC (kN/m&sup2;)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Recommended<br/>SBC for Design<br/>(kN/m&sup2;)</b>", styles["TableHeaderCenter"]),
            ]
            col_widths = [28, 84, 48, 68, 68, 83, 68, 76]
        else:
            table_headers = [
                Paragraph("<b>S. No</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Type of Structure/<br/>Location</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Borehole<br/>No.</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Depth of Foundation<br/>(from E.G.L.) (m)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>R.L. of Foundation<br/>(from E.G.L.) (m)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Strata Description</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Considered SPT-N<br/>Value</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>SBC (kN/m&sup2;)<br/>(Shear Criteria)</b>", styles["TableHeaderCenter"]),
                Paragraph(
                    f"<b>Allowable Bearing<br/>Capacity (kN/m&sup2;)<br/>for {allow_settlement_mm} mm settlement</b>",
                    styles["TableHeaderCenter"],
                ),
                Paragraph("<b>Recommended<br/>SBC for Design<br/>(kN/m&sup2;)</b>", styles["TableHeaderCenter"]),
            ]
            col_widths = [25, 74, 42, 57, 57, 54, 49, 48, 57, 60]

        sbc_rows = [table_headers]
        t_sbc_spans = []
        current_table_row = 1
        s_no_counter = 1
        table_has_sdwr = False

        for bh_idx in sorted(bh_entries_map.keys()):
            bh_label = f"BH-{str(bh_idx + 1).zfill(2)}"
            bh_recs = sorted(bh_entries_map[bh_idx], key=lambda r: r["df_val"])
            structure_desc = _get_bh_structure_desc(bh_idx, bh_recs[0]["entry"] if bh_recs else None)
            bh_start_row = current_table_row

            for e_idx, rec in enumerate(bh_recs):
                e = rec["entry"]
                df_val = rec["df_val"]
                bh_rl = rec["bh_rl"]
                strata_raw = rec["strata_raw"]
                if "sdwr" in strata_raw.lower():
                    table_has_sdwr = True

                df_str = _fmt_depth_num(df_val)
                rl_str = f"{bh_rl - df_val:.3f}"
                strata_escaped = escape(strata_raw)

                s_no_cell = Paragraph(str(s_no_counter), styles["TableCellCenter"]) if e_idx == 0 else ""
                struc_cell = Paragraph(structure_desc, styles["TableCellCenter"]) if e_idx == 0 else ""
                bh_name_cell = Paragraph(f"<b>{bh_label}</b>", styles["TableCellCenter"]) if e_idx == 0 else ""

                if is_rock_group:
                    qs_val = e.get("computedQs") if e.get("computedQs") not in (None, "", "-") else e.get("sbc")
                    rec_val = e.get("computedRecommendedSbc")
                    if qs_val in (None, "", "-"):
                        fb_qs, fb_rec = _compute_rock_sbc_fallback(e)
                        if fb_qs is not None:
                            qs_val = fb_qs
                        if rec_val in (None, "", "-") and fb_rec is not None:
                            rec_val = fb_rec
                    if rec_val in (None, "", "-") and qs_val not in (None, "", "-"):
                        rec_val = qs_val

                    if qs_val not in (None, "", "-"):
                        try:
                            qs_str = f"{float(qs_val):.1f}"
                        except (ValueError, TypeError):
                            qs_str = escape(str(qs_val))
                    else:
                        qs_str = "-"

                    if rec_val not in (None, "", "-"):
                        try:
                            rec_str = str(int(math.floor(float(rec_val) / 5.0 + 0.5)) * 5)
                        except (ValueError, TypeError):
                            rec_str = escape(str(rec_val))
                    else:
                        rec_str = "-"

                    sbc_rows.append([
                        s_no_cell,
                        struc_cell,
                        bh_name_cell,
                        Paragraph(df_str, styles["TableCellCenter"]),
                        Paragraph(rl_str, styles["TableCellCenter"]),
                        Paragraph(strata_escaped, styles["TableCellCenter"]),
                        Paragraph(qs_str, styles["TableCellCenter"]),
                        Paragraph(f"<b>{rec_str}</b>", styles["TableCellBoldCenter"]),
                    ])
                else:
                    n_val = e.get("sbcN") or e.get("fieldNValue") or "50"
                    try:
                        n_str = f"N={int(round(float(n_val)))}"
                    except Exception:
                        n_str = f"N={escape(str(n_val))}"

                    qs_val = e.get("computedQs") if e.get("computedQs") not in (None, "", "-") else e.get("sbc")
                    qa_val = (
                        e.get("computedQa")
                        if e.get("computedQa") not in (None, "", "-")
                        else e.get("allowableBearingCapacity")
                    )
                    if qs_val in (None, "", "-") or qa_val in (None, "", "-"):
                        fb_calc = compute_soil_sbc_sample(
                            e,
                            overburden_rows=overburden_correction_rows,
                            bcf_rows=bcf_setting_rows,
                        )
                        if qs_val in (None, "", "-") and fb_calc.get("qs") is not None:
                            qs_val = fb_calc["qs"]
                        if qa_val in (None, "", "-") and fb_calc.get("qa") is not None:
                            qa_val = fb_calc["qa"]

                    if qs_val not in (None, "", "-"):
                        try:
                            qs_str = f"{float(qs_val):.1f}"
                        except (ValueError, TypeError):
                            qs_str = escape(str(qs_val))
                    else:
                        qs_str = "-"

                    if qa_val not in (None, "", "-"):
                        try:
                            qa_str = f"{float(qa_val):.1f}"
                        except (ValueError, TypeError):
                            qa_str = escape(str(qa_val))
                    else:
                        qa_str = "-"

                    rec_val = e.get("computedRecommendedSbc")
                    if rec_val in (None, "", "-"):
                        try:
                            if qs_val not in (None, "", "-") and qa_val not in (None, "", "-"):
                                rec_val = min(float(qs_val), float(qa_val))
                            elif qs_val not in (None, "", "-"):
                                rec_val = float(qs_val)
                            elif qa_val not in (None, "", "-"):
                                rec_val = float(qa_val)
                        except Exception:
                            pass

                    if rec_val not in (None, "", "-"):
                        try:
                            rec_str = str(int(math.floor(float(rec_val) / 5.0 + 0.5)) * 5)
                        except (ValueError, TypeError):
                            rec_str = escape(str(rec_val))
                    else:
                        rec_str = "-"

                    sbc_rows.append([
                        s_no_cell,
                        struc_cell,
                        bh_name_cell,
                        Paragraph(df_str, styles["TableCellCenter"]),
                        Paragraph(rl_str, styles["TableCellCenter"]),
                        Paragraph(strata_escaped, styles["TableCellCenter"]),
                        Paragraph(n_str, styles["TableCellCenter"]),
                        Paragraph(qs_str, styles["TableCellCenter"]),
                        Paragraph(qa_str, styles["TableCellCenter"]),
                        Paragraph(f"<b>{rec_str}</b>", styles["TableCellBoldCenter"]),
                    ])

                current_table_row += 1

            bh_end_row = current_table_row - 1
            if bh_end_row > bh_start_row:
                t_sbc_spans.append(("SPAN", (0, bh_start_row), (0, bh_end_row)))
                t_sbc_spans.append(("SPAN", (1, bh_start_row), (1, bh_end_row)))
                t_sbc_spans.append(("SPAN", (2, bh_start_row), (2, bh_end_row)))

            s_no_counter += 1

        t_sbc_table = Table(sbc_rows, colWidths=col_widths, repeatRows=1)
        base_sbc_style = [
            ("BACKGROUND", (0, 0), (-1, 0), PEACH_LIGHT),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ("LEFTPADDING", (0, 0), (-1, -1), 3),
            ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ] + t_sbc_spans
        t_sbc_table.setStyle(TableStyle(base_sbc_style))
        story.append(t_sbc_table)
        if table_has_sdwr:
            story.append(
                Paragraph(
                    "<font size=7.5><i>*SDWR = Soft Disintegrated Weathered Rock</i></font>",
                    styles["BodyJustified"],
                )
            )

    if len(considered_dim_labels) == 1:
        dims_note_str = considered_dim_labels[0]
    elif len(considered_dim_labels) == 2:
        dims_note_str = f"{considered_dim_labels[0]} and {considered_dim_labels[1]}"
    elif len(considered_dim_labels) > 2:
        dims_note_str = ", ".join(considered_dim_labels[:-1]) + f", and {considered_dim_labels[-1]}"
    else:
        dims_note_str = "2.0 m &times; 2.0 m"

    story.append(Spacer(1, 6))
    story.append(Paragraph("<b>Note:</b>", styles["BodyJustified"]))
    story.append(
        Paragraph(
            f"1. For the purpose of SBC calculations, foundation dimensions (L x B) of {dims_note_str} have been considered "
            "for Isolated (open) foundation. A sample calculation is provided in the Annexure-III for reference.",
            styles["BodyJustified"],
        )
    )
    story.append(
        Paragraph(
            "2. For N&gt;50, N value is restricted and it is conservatively taken as 50 for the purposes of design calculations.",
            styles["BodyJustified"],
        )
    )
    story.append(
        Paragraph(
            "3. Beyond the termination depth of each borehole, it is assumed that the same soil strata encountered continue. "
            "This assumption has been applied to all boreholes for the purpose of this analysis. If any variations are "
            "encountered beyond the termination depth during excavation, further sampling and analysis is recommended.",
            styles["BodyJustified"],
        )
    )
    story.append(PageBreak())

    # -------------------------------------------------------------
    # PAGE 8: 7.0 RECOMMENDATIONS, 8.0 CLOSEOUT
    # -------------------------------------------------------------
    story.append(Paragraph("7.0   RECOMMENDATIONS", styles["SectionHeading"]))
    material_type = (
        form_data.get("materialType")
        or form_data.get("materialCategory")
        or form_data.get("material_type")
        or ""
    ).strip().lower()
    rec_types = form_data.get("recommendationTypes") or {}
    is_soil_rec = (
        material_type == "soil"
        or (not material_type and bool(rec_types.get("soil")) and not bool(rec_types.get("rock")))
    )

    soil_rec_text = (
        "1. For the proposed Structure, based on the geotechnical characteristics of the encountered strata, "
        "the use of Isolated (Open) Foundation is recommended. The recommended SBC, determined "
        "through analysis and relevant design standards, are provided in Section 6.0 above for "
        "reference.<br/>"
        "2. In case of any loose stratum of soil/boulder, if encountered during execution of work, it is "
        "recommended to remove and rest the foundation on more massive stratum by suitably "
        "adjusting the depth of foundations.<br/>"
        "3. For backfilling purpose, use of any excavated clay soil is not recommended. Instead, it is "
        "recommended to use good granules murrum/ red soil/ clean coarse-grained sand/ crushed stone "
        "or gravel/ quarry dust. Backfilling to be done in layers to achieve a minimum degree of "
        "compaction of 95%.<br/>"
        "4. Suitable protection measures such as installation of drainage channels or berms, construction "
        "of temporary cofferdams by driving sheet piles around excavation or foundation areas shall be "
        "adopted during construction to prevent scouring.<br/>"
        "5. The above recommendations are based on the field and laboratory tests conducted on the soil "
        "and our experience in this regard. If the actual subsoil conditions during excavation for the "
        "foundation differ from the observations reported here, the design experts/consultants should be "
        "referred for suggestions, further investigations."
    )
    default_rec_text = (
        "1. Open / Isolated foundations are feasible for the proposed structure. Depth of foundation shall be taken as "
        "recommended in the safe bearing capacity summary table above.<br/>"
        "2. All loose top soil must be excavated and foundation base should be compacted properly before laying PCC.<br/>"
        "3. In case water table is met during execution, proper dewatering system shall be arranged to keep the foundation pit dry.<br/>"
        "4. Backfilling around foundations should be done using suitable granular material in layers not exceeding 150 mm and well compacted.<br/>"
        "5. Plinth protection of minimum 1.0 m width around the building perimeter is recommended to avoid surface runoff infiltrating the foundation soil."
    )
    rec_text = soil_rec_text if is_soil_rec else default_rec_text
    if form_data.get("recommendations"):
        rec_text = str(form_data.get("recommendations")).replace("\n", "<br/>")
    story.append(Paragraph(rec_text, styles["BodyJustified"]))
    story.append(Spacer(1, 6))

    story.append(Paragraph("8.0   PROJECT CLOSEOUT", styles["SectionHeading"]))
    story.append(
        Paragraph(
            "The field exploration work was completed in all respects. Representative soil samples were tested in the laboratory as per Indian Standard (IS) specifications. "
            "The recommendations provided in this report are based on the sub-surface conditions revealed by the boreholes investigated. If any unusual variation is observed during actual excavation, "
            "the same should be brought to our notice for necessary review and modification.",
            styles["BodyJustified"],
        )
    )
    story.append(Spacer(1, 10))

    # Signatures Table
    prepared_by = form_data.get("reportPreparedBy")
    verified_by = form_data.get("reportVerifiedBy")

    def signature_cell(label: str, people: Any) -> Paragraph:
        if isinstance(people, dict):
            people = [people]
        if not isinstance(people, list):
            people = []
        details = []
        for person in people:
            formatted = _signature_person(person)
            name = escape(formatted["full_name"])
            designation = escape(formatted["designation"])
            if name or designation:
                if name and designation:
                    details.append(f"<b>{name}</b> ({designation})")
                elif name:
                    details.append(f"<b>{name}</b>")
                else:
                    details.append(designation)
        if len(details) == 2:
            details_html = "<br/>and<br/>".join(details)
        elif len(details) > 2:
            details_html = ",<br/>".join(details[:-1]) + ",<br/>and<br/>" + details[-1]
        else:
            details_html = "".join(details)
        return Paragraph(
            f"<b>{label}</b><br/><br/><br/>" + details_html,
            styles["TableCellBoldLeft"],
        )

    sig_table_data = [
        [
            signature_cell("Report Prepared By:", prepared_by),
            signature_cell("Reviewed &amp; Verified By:", verified_by),
        ]
    ]
    t_sig_doc = Table(sig_table_data, colWidths=[USABLE_P_WIDTH / 2, USABLE_P_WIDTH / 2])
    t_sig_doc.setStyle(
        TableStyle([
            ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
            ("TOPPADDING", (0, 0), (-1, -1), 8),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ("LEFTPADDING", (0, 0), (-1, -1), 10),
        ])
    )
    story.append(t_sig_doc)
    story.append(PageBreak())

    # -------------------------------------------------------------
    # PAGE 9: 9.0 REFERENCES
    # -------------------------------------------------------------
    story.append(Paragraph("9.0   REFERENCES", styles["SectionHeading"]))
    raw_selected_is_codes = form_data.get("selectedIsCodes")
    if not (isinstance(raw_selected_is_codes, list) and len(raw_selected_is_codes) > 0):
        raw_is_codes = form_data.get("isCodes")
        if isinstance(raw_is_codes, list) and any(
            isinstance(item, str) or (isinstance(item, dict) and ("code" in item or "description" in item))
            for item in raw_is_codes
        ):
            raw_selected_is_codes = raw_is_codes
        else:
            raw_selected_is_codes = []

    rendered_refs: List[str] = []
    for item in raw_selected_is_codes:
        if isinstance(item, str):
            text = item.strip()
            if text:
                rendered_refs.append(f"&bull;&nbsp;&nbsp;{escape(text)}")
        elif isinstance(item, dict):
            code = str(item.get("code") or "").strip()
            desc = str(item.get("description") or "").strip()
            if not code and not desc:
                k_val = str(item.get("key") or "").strip()
                v_val = str(item.get("value") or "").strip()
                if v_val.upper().startswith("IS"):
                    code, desc = v_val, k_val
                else:
                    code, desc = k_val, v_val
            if code and desc:
                rendered_refs.append(f"&bull;&nbsp;&nbsp;<b>{escape(code)}</b> &ndash; {escape(desc)}")
            elif code or desc:
                rendered_refs.append(f"&bull;&nbsp;&nbsp;{escape(code or desc)}")

    if not rendered_refs:
        rendered_refs = [
            "1. IS 1892 (2021): Subsurface Investigation for Foundations - Code of Practice.",
            "2. IS 2131 (1981): Method for Standard Penetration Test for Soils.",
            "3. IS 6403 (1981): Code of Practice for Determination of Bearing Capacity of Shallow Foundations.",
            "4. IS 8009 (Part 1 - 1976): Code of Practice for Calculation of Settlements of Foundations.",
            "5. IS 2720: Methods of Test for Soils (Relevant Parts).",
        ]

    for r in rendered_refs:
        story.append(Paragraph(r, styles["BulletItem"]))
    story.append(PageBreak())

    # -------------------------------------------------------------
    # PAGE 10: ANNEXURE-I DIVIDER
    # -------------------------------------------------------------
    if has_site_layout:
        story.append(Spacer(1, 180))
        story.append(Paragraph("ANNEXURE-I", styles["DividerTitle"]))
        story.append(Paragraph("(Borehole Location<br/>Identification)", styles["DividerSubtitle"]))
        story.append(Paragraph("&amp;", styles["DividerSubtitle"]))
        story.append(Paragraph("(Field Bore log Data)", styles["DividerSubtitle"]))

        # -------------------------------------------------------------
        # PAGE 11: UPLOADED SITE LAYOUT / BOREHOLE LOCATION PLAN
        # -------------------------------------------------------------
        story.append(PageBreak())
        story.append(site_layout_flowable)
    else:
        story.append(Spacer(1, 200))
        story.append(Paragraph("ANNEXURE-I", styles["DividerTitle"]))
        story.append(Paragraph("(Field Bore log Data)", styles["DividerSubtitle"]))

    # -------------------------------------------------------------
    # PAGES 12+: BORE LOG DATA SHEETS (LANDSCAPE, 100% DYNAMIC)
    # -------------------------------------------------------------
    story.append(NextPageTemplate("landscape"))
    story.append(PageBreak())

    for i in range(num_boreholes):
        bh_num_str = f"BH- {str(i + 1).zfill(2)}"
        bh_log = borehole_logs[i] if i < len(borehole_logs) else []

        m_dep = None
        if i < len(max_depths) and max_depths[i] not in (None, "", "-"):
            try:
                m_dep = float(max_depths[i])
            except (ValueError, TypeError):
                pass
        if m_dep is None and bh_log:
            try:
                m_dep = float(bh_log[-1].get("toDepth") or bh_log[-1].get("depth") or 0.0)
            except (ValueError, TypeError):
                pass
        if m_dep is None:
            m_dep = 3.0

        lat_val = str(latitudes[i]) if i < len(latitudes) and latitudes[i] not in (None, "") else "NA"
        lon_val = str(longitudes[i]) if i < len(longitudes) and longitudes[i] not in (None, "") else "NA"

        # Landscape Top Header
        hdr_rows = [
            [
                Paragraph("<b>Project Name</b>", styles["TableCellBoldCenter"]),
                Paragraph(f"Geotechnical Investigation for “{project_name} at {location}”.", styles["TableCellLeft"]),
                "",
                Paragraph(f"<b>{COMPANY_LEGAL_NAME}</b><br/><font size=6 color='#333333'>{COMPANY_ADDRESS}</font>", styles["TableCellCenter"]),
            ],
            [
                Paragraph("<b>Client Name</b>", styles["TableCellBoldCenter"]),
                Paragraph(f"<b>{client_name}</b>", styles["TableCellBoldLeft"]),
                "",
                "",
            ],
        ]
        t_bore_hdr = Table(hdr_rows, colWidths=[90, 360, 80, 240])
        t_bore_hdr.setStyle(TableStyle([
            ("SPAN", (0, 0), (0, 0)),
            ("SPAN", (1, 0), (2, 0)),
            ("SPAN", (3, 0), (3, 1)),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ]))
        story.append(t_bore_hdr)

        # Banner: BORE LOG DATA SHEET
        t_banner = Table([[Paragraph("<b>BORE LOG DATA SHEET</b>", styles["TableHeaderCenter"])]], colWidths=[USABLE_L_WIDTH])
        t_banner.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), PEACH_HEADER),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ])
        )
        story.append(t_banner)

        # Metadata Table
        meta_rows = [
            [
                Paragraph("<b>Location:</b>", styles["TableCellBoldCenter"]),
                Paragraph(location_short, styles["TableCellCenter"]),
                Paragraph("<b>Method of Boring</b>", styles["TableCellBoldCenter"]),
                Paragraph(":", styles["TableCellCenter"]),
                Paragraph(method_of_boring, styles["TableCellCenter"]),
                Paragraph("<b>Borehole R.L. (m):</b>", styles["TableCellBoldCenter"]),
                Paragraph("100.000", styles["TableCellCenter"]),
            ],
            [
                Paragraph("<b>Borehole No:</b>", styles["TableCellBoldCenter"]),
                Paragraph(f"<b>{bh_num_str}</b>", styles["TableCellBoldCenter"]),
                Paragraph("<b>Borehole Dia.</b>", styles["TableCellBoldCenter"]),
                Paragraph(":", styles["TableCellCenter"]),
                Paragraph("150mm/Nx", styles["TableCellCenter"]),
                Paragraph("<b>G. W.T (m):</b>", styles["TableCellBoldCenter"]),
                Paragraph(escape(get_bh_gwt(i)), styles["TableCellCenter"]),
            ],
            [
                Paragraph("<b>Type of Structure:</b>", styles["TableCellBoldCenter"]),
                Paragraph(project_name[:40], styles["TableCellCenter"]),
                Paragraph("<b>Start Date</b>", styles["TableCellBoldCenter"]),
                Paragraph(":", styles["TableCellCenter"]),
                Paragraph(escape(get_bh_start_date(i)), styles["TableCellCenter"]),
                Paragraph("<b>Latitude (&deg;)</b>", styles["TableCellBoldCenter"]),
                Paragraph(lat_val, styles["TableCellCenter"]),
            ],
            [
                Paragraph("<b>Termination Depth (m) :</b>", styles["TableCellBoldCenter"]),
                Paragraph(f"{m_dep:.2f}", styles["TableCellBoldCenter"]),
                Paragraph("<b>Completion Date</b>", styles["TableCellBoldCenter"]),
                Paragraph(":", styles["TableCellCenter"]),
                Paragraph(escape(get_bh_completion_date(i)), styles["TableCellCenter"]),
                Paragraph("<b>Longitude (&deg;)</b>", styles["TableCellBoldCenter"]),
                Paragraph(lon_val, styles["TableCellCenter"]),
            ],
        ]
        t_meta = Table(meta_rows, colWidths=[120, 140, 150, 20, 130, 110, 100])
        t_meta.setStyle(
            TableStyle([
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
            ])
        )
        story.append(t_meta)

        # Bore Log Table Rows
        table_bh_log = [
            [
                Paragraph("<b>S.No.</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Strata Description</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Strata<br/>Symbol</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Depth of Drilling<br/>(m)</b>", styles["TableHeaderCenter"]),
                "",
                Paragraph("<b>Standard Penetration Test<br/>(No.of Blows)</b>", styles["TableHeaderCenter"]),
                "", "",
                Paragraph("<b>N-Value<br/>(IS-2131)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Sample<br/>Collection Type</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>CR (%)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>RQD (%)</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>Remarks</b>", styles["TableHeaderCenter"]),
            ],
            [
                "", "", "",
                Paragraph("<b>From</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>To</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>0-15 cm</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>15-30cm</b>", styles["TableHeaderCenter"]),
                Paragraph("<b>30-45cm</b>", styles["TableHeaderCenter"]),
                "", "", "", "", "",
            ],
        ]

        t_data_log_style = [
            ("SPAN", (0, 0), (0, 1)),
            ("SPAN", (1, 0), (1, 1)),
            ("SPAN", (2, 0), (2, 1)),
            ("SPAN", (3, 0), (4, 0)),
            ("SPAN", (5, 0), (7, 0)),
            ("SPAN", (8, 0), (8, 1)),
            ("SPAN", (9, 0), (9, 1)),
            ("SPAN", (10, 0), (10, 1)),
            ("SPAN", (11, 0), (11, 1)),
            ("SPAN", (12, 0), (12, 1)),
            ("BACKGROUND", (0, 0), (-1, 1), PEACH_LIGHT),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 3),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
        ]

        rows_to_render = []
        if bh_log:
            for r_idx, r in enumerate(bh_log):
                s_no = str(r_idx + 1)
                strata = r.get("soilType") or r.get("description") or "Soil"
                prev_to = bh_log[r_idx - 1].get("toDepth") or bh_log[r_idx - 1].get("depth") if r_idx > 0 else 0.0
                try:
                    from_d = f"{float(r.get('fromDepth') or prev_to or 0.0):.2f}"
                except Exception:
                    from_d = str(r.get("fromDepth") or "0.00")
                try:
                    to_d = f"{float(r.get('toDepth') or r.get('depth') or 0.0):.2f}"
                except Exception:
                    to_d = str(r.get("toDepth") or r.get("depth") or "-")
                nature = r.get("natureOfSampling") or ("DS" if r_idx == 0 else "SPT")
                is_ds = nature == "DS"

                b1 = "-" if is_ds else (str(r.get("spt1")) if r.get("spt1") not in (None, "") else "-")
                b2 = "-" if is_ds else (str(r.get("spt2")) if r.get("spt2") not in (None, "") else "-")
                b3 = "-" if is_ds else (str(r.get("spt3")) if r.get("spt3") not in (None, "") else "-")

                n_val = compute_n_value(r, method_of_boring)
                if n_val == ">50" and b3 == "50":
                    b3 = "50R"

                cr = str(r.get("coreRecovery") or r.get("cr") or "-")
                rqd = str(r.get("rqd") or "-")
                rem = r.get("remarks") or ("SPT Collected" if nature == "SPT" else "-")

                rows_to_render.append((s_no, strata, from_d, to_d, b1, b2, b3, n_val, nature, cr, rqd, rem))
        else:
            rows_to_render = [
                ("1", "Soil", "0.00", "1.50", "-", "-", "-", "-", "DS", "-", "-", "-"),
            ]

        for r_sno, r_strata, r_from, r_to, r_b1, r_b2, r_b3, r_n, r_stype, r_cr, r_rqd, r_rem in rows_to_render:
            table_bh_log.append([
                Paragraph(r_sno, styles["TableCellCenter"]),
                Paragraph(r_strata, styles["TableCellCenter"]),
                "",
                Paragraph(r_from, styles["TableCellCenter"]),
                Paragraph(r_to, styles["TableCellCenter"]),
                Paragraph(r_b1, styles["TableCellCenter"]),
                Paragraph(r_b2, styles["TableCellCenter"]),
                Paragraph(r_b3, styles["TableCellCenter"]),
                Paragraph(f"<b>{r_n}</b>", styles["TableCellBoldCenter"]),
                Paragraph(r_stype, styles["TableCellCenter"]),
                Paragraph(r_cr, styles["TableCellCenter"]),
                Paragraph(r_rqd, styles["TableCellCenter"]),
                Paragraph(r_rem, styles["TableCellCenter"]),
            ])

        for r_i in range(2, len(table_bh_log)):
            col_color = colors.HexColor("#cbd5e1") if r_i == 2 else colors.HexColor("#fed7aa")
            t_data_log_style.append(("BACKGROUND", (2, r_i), (2, r_i), col_color))

        t_data_log = Table(table_bh_log, colWidths=[35, 85, 45, 50, 50, 50, 50, 50, 48, 65, 48, 48, 146], repeatRows=2)
        t_data_log.setStyle(TableStyle(t_data_log_style))
        story.append(t_data_log)

        # Legend footer table
        legend_rows = [
            [
                Paragraph("<b>Description:</b>", styles["TableCellBoldCenter"]),
                Paragraph("SPT - Standard Penetration Test", styles["TableCellCenter"]),
                Paragraph("CR - Core Recovery", styles["TableCellCenter"]),
                Paragraph("Borehole R.L - Borehole Reduced Level", styles["TableCellCenter"]),
                Paragraph("WS - Washed Sample", styles["TableCellCenter"]),
            ],
            [
                "",
                Paragraph("DS - Disturbed Sample", styles["TableCellCenter"]),
                Paragraph("RQD - Rock Quality Designation", styles["TableCellCenter"]),
                Paragraph("G.W.T - Ground Water Level", styles["TableCellCenter"]),
                Paragraph("NA - Not Available", styles["TableCellCenter"]),
            ],
        ]
        t_leg = Table(legend_rows, colWidths=[120, 160, 160, 160, 170])
        t_leg.setStyle(
            TableStyle([
                ("SPAN", (0, 0), (0, 1)),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ])
        )
        story.append(t_leg)

        # Signature row
        sig_rows = [
            [
                Paragraph("<b>Site Engineer’s Signature:</b>", styles["TableCellBoldLeft"]),
                Paragraph("<b>Client’s Signature:</b>", styles["TableCellBoldLeft"]),
            ]
        ]
        t_sig = Table(sig_rows, colWidths=[USABLE_L_WIDTH / 2, USABLE_L_WIDTH / 2])
        t_sig.setStyle(
            TableStyle([
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
            ])
        )
        story.append(t_sig)
        if i < num_boreholes - 1:
            story.append(PageBreak())

    # Switch back to Portrait BEFORE breaking to ANNEXURE-II divider
    story.append(NextPageTemplate("portrait"))
    story.append(PageBreak())

    # -------------------------------------------------------------
    # ANNEXURE-II DIVIDER
    # -------------------------------------------------------------
    story.append(Spacer(1, 200))
    story.append(Paragraph("ANNEXURE-II", styles["DividerTitle"]))
    story.append(Paragraph("(Summary of Lab test Results)", styles["DividerSubtitle"]))
    story.append(PageBreak())

    # -------------------------------------------------------------
    # SUMMARY OF LAB TEST RESULTS TABLE (100% DYNAMIC)
    # -------------------------------------------------------------
    story.append(Spacer(1, 10))
    story.append(Paragraph("<b>SUMMARY OF LAB TEST RESULT</b>", styles["CoverMainTitle"]))
    story.append(Spacer(1, 8))

    lab_res_rows = [
        [
            Paragraph("<b>Bore<br/>Hole</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Type of Structure /<br/>Location</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Depth<br/>(m)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Moisture<br/>Content (%)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Grain Size Distribution</b>", styles["TableHeaderCenter"]),
            "", "",
            Paragraph("<b>Atterberg Limits</b>", styles["TableHeaderCenter"]),
            "", "",
        ],
        [
            "", "", "", "",
            Paragraph("<b>Gravel<br/>(%)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Sand<br/>(%)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Silt &amp;<br/>Clay (%)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Liquid<br/>Limit (%)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Plastic<br/>Limit (%)</b>", styles["TableHeaderCenter"]),
            Paragraph("<b>Plasticity<br/>Index</b>", styles["TableHeaderCenter"]),
        ],
        [
            Paragraph("<b>Test Method</b>", styles["TableCellBoldCenter"]),
            "",
            "",
            Paragraph("<b>IS 2720<br/>Part 2: 1973</b>", styles["TableCellBoldCenter"]),
            Paragraph("<b>IS 2720 Part 4: 1985</b>", styles["TableCellBoldCenter"]),
            "", "",
            Paragraph("<b>IS 2720 Part 5: 1985</b>", styles["TableCellBoldCenter"]),
            "", "",
        ],
    ]

    t_lab_res_style = [
        ("SPAN", (0, 0), (0, 1)),
        ("SPAN", (1, 0), (1, 1)),
        ("SPAN", (2, 0), (2, 1)),
        ("SPAN", (0, 2), (2, 2)),
        ("SPAN", (3, 0), (3, 1)),
        ("SPAN", (4, 0), (6, 0)),
        ("SPAN", (7, 0), (9, 0)),
        ("SPAN", (4, 2), (6, 2)),
        ("SPAN", (7, 2), (9, 2)),
        ("BACKGROUND", (0, 0), (-1, 2), PEACH_LIGHT),
        ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]

    for bh_idx in range(num_boreholes):
        bh_id = f"BH-{str(bh_idx + 1).zfill(2)}"
        bh_log = borehole_logs[bh_idx] if bh_idx < len(borehole_logs) else []
        bh_lab = lab_tests[bh_idx] if bh_idx < len(lab_tests) else []
        spt_idx = 0

        bh_struct_val = (
            str(bh_structure_types[bh_idx]).strip()
            if bh_idx < len(bh_structure_types) and bh_structure_types[bh_idx] not in (None, "")
            else ""
        )
        bh_loc_val = (
            str(bh_locations[bh_idx]).strip()
            if bh_idx < len(bh_locations) and bh_locations[bh_idx] not in (None, "")
            else ""
        )
        if bh_struct_val and bh_loc_val:
            bh_struct_loc_label = (
                escape(bh_struct_val)
                if bh_loc_val.lower() == bh_struct_val.lower()
                else f"{escape(bh_struct_val)} / {escape(bh_loc_val)}"
            )
        else:
            bh_struct_loc_label = escape(bh_struct_val or bh_loc_val or location_short)

        if bh_log:
            for r_idx, r in enumerate(bh_log):
                prev_to = bh_log[r_idx - 1].get("toDepth") or bh_log[r_idx - 1].get("depth") if r_idx > 0 else 0.0
                try:
                    f_d = float(r.get("fromDepth") or prev_to or 0.0)
                except Exception:
                    f_d = 0.0
                try:
                    t_d = float(r.get("toDepth") or r.get("depth") or 0.0)
                except Exception:
                    t_d = 0.0
                dep_str = f"{f_d:.2f}-{t_d:.2f}"
                is_ds = r.get("natureOfSampling") == "DS"

                loc_cell = Paragraph(bh_struct_loc_label, styles["TableCellCenter"])
                curr_r_idx = len(lab_res_rows)
                bh_cell = Paragraph(bh_id, styles["TableCellCenter"])

                if is_ds:
                    lab_res_rows.append([
                        bh_cell,
                        loc_cell,
                        Paragraph(dep_str, styles["TableCellCenter"]),
                        Paragraph("Only the Disturbed Soil (DS) was collected. Hence, no test was performed.", styles["TableCellCenter"]),
                        "", "", "", "", "", "",
                    ])
                    t_lab_res_style.append(("SPAN", (3, curr_r_idx), (9, curr_r_idx)))
                else:
                    lab_item = None
                    if bh_lab:
                        for cand in bh_lab:
                            if not isinstance(cand, dict):
                                continue
                            cand_dep = cand.get("depth")
                            if cand_dep in (None, "", "-"):
                                continue
                            try:
                                if abs(float(cand_dep) - f_d) < 0.01:
                                    lab_item = cand
                                    break
                            except Exception:
                                if str(cand_dep).strip() == dep_str:
                                    lab_item = cand
                                    break
                        if not lab_item and spt_idx < len(bh_lab):
                            lab_item = bh_lab[spt_idx]
                        spt_idx += 1

                    if not isinstance(lab_item, dict):
                        continue

                    def _fmt_lab_num(raw_val: Any, decimals: int) -> str:
                        if raw_val in (None, "", "-"):
                            return "-"
                        s_val = str(raw_val).strip()
                        if not s_val or s_val == "-":
                            return "-"
                        try:
                            return f"{float(s_val):.{decimals}f}"
                        except (ValueError, TypeError):
                            return escape(s_val)

                    def _fmt_lab_text(raw_val: Any) -> str:
                        if raw_val in (None, "", "-"):
                            return "-"
                        s_val = str(raw_val).strip()
                        return escape(s_val) if s_val and s_val != "-" else "-"

                    mc_str = _fmt_lab_num(lab_item.get("moistureContent"), 1)
                    gs = lab_item.get("grainSizeDistribution") or {}
                    grav_str = _fmt_lab_num(gs.get("gravel"), 2)
                    sand_str = _fmt_lab_num(gs.get("sand"), 2)
                    silt_str = _fmt_lab_num(gs.get("siltAndClay"), 2)
                    at = lab_item.get("atterbergLimits") or {}
                    ll_str = _fmt_lab_text(at.get("liquidLimit"))
                    pl_raw = _fmt_lab_text(at.get("plasticLimit"))
                    pi_str = _fmt_lab_text(at.get("plasticityIndex"))
                    if pl_raw.lower() in ("np", "non-plastic", "non plastic"):
                        pl_str = "Non-Plastic"
                        pi_str = "-"
                    else:
                        pl_str = pl_raw

                    has_any_lab_test = any(
                        val != "-"
                        for val in (mc_str, grav_str, sand_str, silt_str, ll_str, pl_str, pi_str)
                    )
                    if not has_any_lab_test:
                        continue

                    lab_res_rows.append([
                        bh_cell,
                        loc_cell,
                        Paragraph(dep_str, styles["TableCellCenter"]),
                        Paragraph(mc_str, styles["TableCellCenter"]),
                        Paragraph(grav_str, styles["TableCellCenter"]),
                        Paragraph(sand_str, styles["TableCellCenter"]),
                        Paragraph(silt_str, styles["TableCellCenter"]),
                        Paragraph(ll_str, styles["TableCellCenter"]),
                        Paragraph(pl_str, styles["TableCellCenter"]),
                        Paragraph(pi_str, styles["TableCellCenter"]),
                    ])
        else:
            curr_r_idx = len(lab_res_rows)
            loc_cell = Paragraph(bh_struct_loc_label, styles["TableCellCenter"])
            lab_res_rows.append([
                Paragraph(bh_id, styles["TableCellCenter"]),
                loc_cell,
                Paragraph("0.00-1.50", styles["TableCellCenter"]),
                Paragraph("Only the Disturbed Soil (DS) was collected. Hence, no test was performed.", styles["TableCellCenter"]),
                "", "", "", "", "", "",
            ])
            t_lab_res_style.append(("SPAN", (3, curr_r_idx), (9, curr_r_idx)))

    t_lab_res = Table(lab_res_rows, colWidths=[38, 80, 55, 48, 42, 42, 44, 45, 52, 48], repeatRows=3)
    t_lab_res.setStyle(TableStyle(t_lab_res_style))
    story.append(t_lab_res)
    story.append(PageBreak())

    # -------------------------------------------------------------
    # ANNEXURE-III: COLLECT SELECTED SAMPLE CALCULATION ENTRIES
    # -------------------------------------------------------------
    selected_sample_entries: List[tuple] = []  # (bh_idx, entry_dict, is_rock)
    for idx_s, bh_s in enumerate(sbc_details):
        entries_iter = (
            bh_s if isinstance(bh_s, list) else ([bh_s] if isinstance(bh_s, dict) else [])
        )
        bh_log_s = borehole_logs[idx_s] if idx_s < len(borehole_logs) else []
        for entry in entries_iter:
            if isinstance(entry, dict) and bool(entry.get("includeInSampleCalc")):
                d_tmp = _parse_float(
                    entry.get("sbcD")
                    if entry.get("sbcD") not in (None, "")
                    else (entry.get("df") or entry.get("depthFromGL") or entry.get("depth"))
                ) or 0.0
                strata_tmp = entry.get("strata") or get_strata_at_depth(bh_log_s, d_tmp)
                selected_sample_entries.append((idx_s, entry, _is_rock_sbc_entry(entry, strata_tmp)))

    if not selected_sample_entries:
        fallback_sbc: Dict[str, Any] = {}
        fallback_bh_idx = 0
        for idx_s, bh_s in enumerate(sbc_details):
            if isinstance(bh_s, list) and bh_s:
                fallback_sbc = bh_s[0] if isinstance(bh_s[0], dict) else {}
                fallback_bh_idx = idx_s
                break
            elif isinstance(bh_s, dict) and bh_s:
                fallback_sbc = bh_s
                fallback_bh_idx = idx_s
                break
        bh_log_f = borehole_logs[fallback_bh_idx] if fallback_bh_idx < len(borehole_logs) else []
        d_f = _parse_float(
            fallback_sbc.get("sbcD")
            if fallback_sbc.get("sbcD") not in (None, "")
            else (fallback_sbc.get("df") or fallback_sbc.get("depthFromGL") or fallback_sbc.get("depth"))
        ) or 0.0
        strata_f = fallback_sbc.get("strata") or get_strata_at_depth(bh_log_f, d_f)
        selected_sample_entries.append((fallback_bh_idx, fallback_sbc, _is_rock_sbc_entry(fallback_sbc, strata_f)))

    has_rock_sample = any(item[2] for item in selected_sample_entries)
    has_soil_sample = any(not item[2] for item in selected_sample_entries)

    if pile_recommended:
        annexure_iii_subtitle = "(Sample calculation for soil SBC &amp; pile capacity)"
    elif len(selected_sample_entries) > 1 or (has_rock_sample and has_soil_sample):
        annexure_iii_subtitle = "(Sample Calculations for Safe Bearing Capacity)"
    elif has_rock_sample:
        annexure_iii_subtitle = "(Sample Calculation for Rock SBC)"
    else:
        annexure_iii_subtitle = "(Sample Calculation for Soil SBC)"

    story.append(Spacer(1, 200))
    story.append(Paragraph("ANNEXURE-III", styles["DividerTitle"]))
    story.append(Paragraph(annexure_iii_subtitle, styles["DividerSubtitle"]))
    story.append(PageBreak())

    # -------------------------------------------------------------
    # SBC SAMPLE CALCULATIONS (DYNAMIC - ONE OR MULTIPLE SELECTED)
    # -------------------------------------------------------------
    def _fmt_num(val: Optional[float], dec: int = 2, suffix: str = "") -> str:
        if val is None:
            return "-"
        return f"{val:.{dec}f}{suffix}"

    def _fmt_g(val: Optional[float]) -> str:
        if val is None:
            return "-"
        return f"{val:g}"

    factor_heading_style = ParagraphStyle(
        "FactorHeading",
        parent=styles["BodyJustified"],
        fontName="Times-Roman",
        fontSize=9.5,
        leading=12.5,
        alignment=0,
        spaceAfter=0,
    )
    factor_sym_style = ParagraphStyle(
        "FactorSym",
        parent=styles["BodyJustified"],
        fontName="Times-Roman",
        fontSize=9.5,
        leading=12.5,
        alignment=1,
        spaceAfter=0,
    )
    factor_sym_bold_style = ParagraphStyle(
        "FactorSymBold",
        parent=factor_sym_style,
        fontName="Times-Bold",
    )
    factor_val_style = ParagraphStyle(
        "FactorVal",
        parent=styles["BodyJustified"],
        fontName="Times-Roman",
        fontSize=9.5,
        leading=12.5,
        alignment=1,
        spaceAfter=0,
    )
    factor_left_style = ParagraphStyle(
        "FactorLeft",
        parent=styles["BodyJustified"],
        fontName="Times-Roman",
        fontSize=9.5,
        leading=12.5,
        alignment=0,
        spaceAfter=0,
    )

    _ROCK_ELASTIC_PRESETS = {
        "20000000": (20000000.0, 0.10),
        "10000000": (10000000.0, 0.20),
        "5000000": (5000000.0, 0.30),
        "1000000": (1000000.0, 0.40),
    }

    for sample_idx, (sample_bh_idx, sample_sbc, is_rock_sample) in enumerate(selected_sample_entries):
        if sample_idx > 0:
            story.append(PageBreak())

        sample_bh_label = f"BH-{str(sample_bh_idx + 1).zfill(2)}"
        sample_structure = (
            str(bh_structure_types[sample_bh_idx]).strip()
            if sample_bh_idx < len(bh_structure_types) and bh_structure_types[sample_bh_idx] not in (None, "")
            else project_name
        )
        sample_location = (
            str(bh_locations[sample_bh_idx]).strip()
            if sample_bh_idx < len(bh_locations) and bh_locations[sample_bh_idx] not in (None, "")
            else location_short
        )

        if is_rock_sample:
            # Design of Foundation Resting on Rock as per IS 12070-1987 (matches Master Copy Page 40)
            r_df = _parse_float(sample_sbc.get("df") or sample_sbc.get("sbcD") or sample_sbc.get("depthFromGL") or sample_sbc.get("depthTop"))
            r_b = _parse_float(sample_sbc.get("widthB") or sample_sbc.get("sbcB") or sample_sbc.get("width")) or 3.0
            r_l = _parse_float(sample_sbc.get("lengthL") or sample_sbc.get("sbcL") or sample_sbc.get("footingLength")) or r_b
            use_pli = bool(sample_sbc.get("usePli"))
            pli_val = _parse_float(sample_sbc.get("pli"))
            qc_val = (22.0 * pli_val) if (use_pli and pli_val is not None) else _parse_float(sample_sbc.get("qc"))
            nj_val = _parse_float(sample_sbc.get("rockTypeNj")) or 0.40
            cw_val = _parse_float(sample_sbc.get("cw")) or 0.50
            cj_val = _parse_float(sample_sbc.get("cj")) or 0.50

            qs_nmm2 = (qc_val * nj_val * cw_val * cj_val) if qc_val is not None else None
            qs_knm2 = (qs_nmm2 * 1000.0) if qs_nmm2 is not None else None
            stored_qs = _parse_float(sample_sbc.get("computedQs"))
            design_sbp = stored_qs if stored_qs is not None else (
                math.floor((qs_knm2 * 0.85) / 10.0) * 10.0 if qs_knm2 is not None else None
            )
            stored_rec = _parse_float(sample_sbc.get("computedRecommendedSbc"))
            rec_sbc = stored_rec if stored_rec is not None else design_sbp

            # Elastic properties & immediate settlement
            preset_key = str(sample_sbc.get("selectedElasticIndex") or "20000000")
            preset_e, preset_mu = _ROCK_ELASTIC_PRESETS.get(preset_key, (20000000.0, 0.10))
            if bool(sample_sbc.get("isCustomSettlement")):
                e_val = _parse_float(sample_sbc.get("customE")) or preset_e
                mu_val = _parse_float(sample_sbc.get("customMu"))
                if mu_val is None:
                    mu_val = preset_mu
            else:
                e_val, mu_val = preset_e, preset_mu

            i_factor = 0.82 if (r_b > 0 and r_l > 0 and abs(r_b - r_l) < 1e-6) else 1.00
            q_for_settle = qs_knm2 if qs_knm2 is not None else (rec_sbc if rec_sbc is not None else 0.0)
            si_mm = (((q_for_settle * r_b * (1.0 - mu_val * mu_val) * i_factor) / e_val) * 1000.0) if (e_val and e_val > 0 and q_for_settle > 0) else None

            t_rock_title = Table(
                [[Paragraph("<b>Design of Foundation Resting on Rock as per IS 12070-1987</b>", styles["TableHeaderCenter"])]],
                colWidths=[USABLE_P_WIDTH],
            )
            t_rock_title.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), PEACH_HEADER),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]))
            story.append(t_rock_title)
            story.append(Spacer(1, 8))

            rock_rows = [
                [Paragraph("<b>Project</b>", styles["TableCellBoldLeft"]), Paragraph(escape(project_name), styles["TableCellLeft"]), "", ""],
                [Paragraph("<b>Structure / Location</b>", styles["TableCellBoldLeft"]), Paragraph(f"{escape(sample_structure)} / {escape(sample_location)}", styles["TableCellLeft"]), "", ""],
                [Paragraph("<b>Bearing capacity Calculation (IS 12070:1987)</b>", styles["TableCellBoldLeft"]), "", Paragraph("<b>q<sub>s</sub> = q<sub>c</sub> &times; N<sub>j</sub> &times; C<sub>w</sub> &times; C<sub>j</sub></b>", styles["TableCellBoldCenter"]), ""],
                [Paragraph("Based on Borehole", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(f"<b>{sample_bh_label}</b>", styles["TableCellCenter"]), Paragraph("", styles["TableCellLeft"])],
                [Paragraph("Depth of foundation (D<sub>f</sub>)", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_g(r_df), styles["TableCellCenter"]), Paragraph("m", styles["TableCellLeft"])],
                [Paragraph("Width of foundation, B", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_g(r_b), styles["TableCellCenter"]), Paragraph("m", styles["TableCellLeft"])],
                [Paragraph("Length of foundation, L", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_g(r_l), styles["TableCellCenter"]), Paragraph("m", styles["TableCellLeft"])],
                [Paragraph("Compressive strength of rock, q<sub>c</sub>", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(qc_val, 2), styles["TableCellCenter"]), Paragraph("N/mm&sup2;" + (" (22 &times; PLI)" if use_pli else ""), styles["TableCellLeft"])],
                [Paragraph("Joint factor, N<sub>j</sub>", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(nj_val, 2), styles["TableCellCenter"]), Paragraph("As per IS 12070", styles["TableCellLeft"])],
                [Paragraph("Water correction factor, C<sub>w</sub>", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(cw_val, 2), styles["TableCellCenter"]), Paragraph("", styles["TableCellLeft"])],
                [Paragraph("Joint condition factor, C<sub>j</sub>", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(cj_val, 2), styles["TableCellCenter"]), Paragraph("", styles["TableCellLeft"])],
                [Paragraph("Safe bearing pressure, q<sub>s</sub>", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(qs_nmm2, 3), styles["TableCellCenter"]), Paragraph("N/mm&sup2;", styles["TableCellLeft"])],
                [Paragraph("", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(qs_knm2, 1), styles["TableCellCenter"]), Paragraph("kN/m&sup2;", styles["TableCellLeft"])],
                [Paragraph("<b>Design Safe Bearing Pressure (85% of q<sub>s</sub>)</b>", styles["TableCellBoldLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(f"<b>{_fmt_num(design_sbp, 1)}</b>", styles["TableCellBoldCenter"]), Paragraph("<b>kN/m&sup2;</b>", styles["TableCellBoldLeft"])],
                [Paragraph("<b>For safe design, recommended SBC</b>", styles["TableCellBoldLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(f"<b>{_fmt_num(rec_sbc, 1)}</b>", styles["TableCellBoldCenter"]), Paragraph("<b>kN/m&sup2;</b>", styles["TableCellBoldLeft"])],
                [Paragraph("<b>Settlement Calculation:</b> &nbsp; Immediate Settlement, S<sub>i</sub> = [q &times; B &times; (1 &minus; &mu;&sup2;) &times; I] / E", styles["TableCellBoldLeft"]), "", "", ""],
                [Paragraph("Net intensity of Pressure, q", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(q_for_settle, 1), styles["TableCellCenter"]), Paragraph("kN/m&sup2;", styles["TableCellLeft"])],
                [Paragraph("Poisson's ratio, &mu;", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(mu_val, 2), styles["TableCellCenter"]), Paragraph("", styles["TableCellLeft"])],
                [Paragraph("Influence / Rigidity Factor, I", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(i_factor, 2), styles["TableCellCenter"]), Paragraph("", styles["TableCellLeft"])],
                [Paragraph("Modulus of Elasticity of rock strata, E", styles["TableCellLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(_fmt_num(e_val, 1), styles["TableCellCenter"]), Paragraph("kN/m&sup2;", styles["TableCellLeft"])],
                [Paragraph(f"<b>Immediate Settlement, S<sub>i</sub> (for {_fmt_dim_num(r_l)} m &times; {_fmt_dim_num(r_b)} m footing)</b>", styles["TableCellBoldLeft"]), Paragraph("=", styles["TableCellCenter"]), Paragraph(f"<b>{_fmt_num(si_mm, 2)}</b>", styles["TableCellBoldCenter"]), Paragraph("<b>mm</b>", styles["TableCellBoldLeft"])],
            ]

            t_rock_calc = Table(rock_rows, colWidths=[235, 25, 110, 153])
            t_rock_calc.setStyle(TableStyle([
                ("SPAN", (1, 0), (3, 0)),
                ("SPAN", (1, 1), (3, 1)),
                ("SPAN", (0, 2), (1, 2)),
                ("SPAN", (2, 2), (3, 2)),
                ("SPAN", (0, 15), (3, 15)),
                ("BACKGROUND", (0, 2), (3, 2), PEACH_LIGHT),
                ("BACKGROUND", (0, 15), (3, 15), GRAY_BG),
                ("BOX", (0, 0), (-1, -1), 0.7, BORDER_BLACK),
                ("LINEBELOW", (0, 0), (-1, 2), 0.5, BORDER_BLACK),
                ("LINEABOVE", (0, 15), (-1, 15), 0.7, BORDER_BLACK),
                ("LINEBELOW", (0, 15), (-1, 15), 0.5, BORDER_BLACK),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 3.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ]))
            story.append(t_rock_calc)
            story.append(Spacer(1, 6))
            if rec_sbc is not None:
                safety_status = "safe" if (si_mm is None or si_mm <= 12.0) else "exceeds 12 mm limit"
                story.append(
                    Paragraph(
                        f"<b>Since allowable settlement is 12 mm, SBC of {_fmt_num(rec_sbc, 1)} kN/m&sup2; recommended for an isolated footing size up to {_fmt_dim_num(r_l)} m &times; {_fmt_dim_num(r_b)} m is {safety_status}.</b>",
                        styles["BodyJustified"],
                    )
                )
            continue

        # Soil SBC Sample Calculation (IS 6403:1981 & IS 8009-I)
        t_calc_title = Table([[Paragraph("<b>CALCULATION OF BEARING CAPACITY BASED ON SHEAR CRITERIA AS PER IS 6403:1981</b>", styles["TableHeaderCenter"])]], colWidths=[USABLE_P_WIDTH])
        t_calc_title.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), PEACH_HEADER),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("ALIGN", (0, 0), (-1, -1), "CENTER"),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]))
        story.append(t_calc_title)
        story.append(Spacer(1, 8))

        calc = compute_soil_sbc_sample(
            sample_sbc,
            overburden_rows=overburden_correction_rows,
            bcf_rows=bcf_setting_rows,
        )

        c_b = calc["b"]
        c_l = calc["l"]
        c_df = calc["df"] if calc["df"] is not None else calc["d"]
        c_d = calc["d"]
        c_n_str = _fmt_g(calc["n"])
        c_nr_str = _fmt_num(calc["nr"], 2) if (calc["nr"] is not None and calc["nr"] != calc["n"]) else _fmt_g(calc["nr"])
        c_c_str = _fmt_g(calc["c"])
        c_phi_str = _fmt_g(calc["phi"])
        c_gamma_str = _fmt_g(calc["gamma"])
        c_strata = sample_sbc.get("strata") or get_strata_at_depth(
            borehole_logs[sample_bh_idx] if sample_bh_idx < len(borehole_logs) else [],
            c_d if c_d is not None else 0.0,
        )
        c_qs = calc["qs"]
        c_qd = calc["qd"]
        c_qa = calc["qa"]
        c_fos = calc["fos"]
        c_w_prime = calc["w_prime"]

        calc_meta = [
            ("Structure", f": {escape(sample_structure)}", "Strata Description", f"= {escape(c_strata)}"),
            ("Location", f": {escape(sample_location)}", "Standard Penetration Number (N) from SPT Test", f"= {escape(c_n_str)}"),
            ("Borehole No.", f": {sample_bh_label}", "Corrected standard Penetration Number (N)", f"= {escape(c_nr_str)}"),
            ("Depth from GL", f": {_fmt_num(c_d, 2, ' m')}", "Considered Cohesion (C)", f"= {escape(c_c_str)} kN/m&sup2;" if calc["c"] is not None else "= -"),
            ("", "", "Considered Angle of internal friction (&Oslash;)", f"= {escape(c_phi_str)} Deg" if calc["phi"] is not None else "= -"),
        ]
        t_calc_meta = Table([[
            Paragraph(f"<b>{k1}</b>", styles["TableCellBoldLeft"]),
            Paragraph(v1, styles["TableCellLeft"]),
            Paragraph(f"<b>{k2}</b>", styles["TableCellBoldLeft"]),
            Paragraph(v2, styles["TableCellLeft"]),
        ] for k1, v1, k2, v2 in calc_meta], colWidths=[90, 160, 180, 90])
        t_calc_meta.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 1),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
        ]))
        story.append(t_calc_meta)
        story.append(Spacer(1, 6))

        regime = calc["regime"]
        if regime == "local":
            story.append(Paragraph("<b>As &Oslash; &le; 28&deg; it is Local Shear failure.</b>", styles["BodyJustified"]))
            story.append(Paragraph("In case of Local Shear Failure, the net ultimate bearing capacity is given by:", styles["BodyJustified"]))
            formula_str = (
                "<b>q<sub>d</sub> = 2/3 C N'<sub>c</sub> s<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + q (N'<sub>q</sub> &ndash; 1) s<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N'<sub>&gamma;</sub> s<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W'</b>"
            )
        elif regime == "general":
            story.append(Paragraph("<b>As &Oslash; &ge; 36&deg; it is General Shear failure.</b>", styles["BodyJustified"]))
            story.append(Paragraph("In case of General Shear Failure, the net ultimate bearing capacity is given by:", styles["BodyJustified"]))
            formula_str = (
                "<b>q<sub>d</sub> = C N<sub>c</sub> s<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + q (N<sub>q</sub> &ndash; 1) s<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N<sub>&gamma;</sub> s<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W'</b>"
            )
        else:
            story.append(Paragraph("<b>As 28&deg; &lt; &Oslash; &lt; 36&deg; it is Intermediate Shear failure.</b>", styles["BodyJustified"]))
            story.append(Paragraph("In case of Intermediate Shear Failure, the net ultimate bearing capacity is given by:", styles["BodyJustified"]))
            formula_str = (
                "<b>q<sub>d</sub> = 1/2 {[C N<sub>c</sub> s<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + q (N<sub>q</sub> &ndash; 1) s<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N<sub>&gamma;</sub> s<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W']<br/>"
                "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+ [2/3 C N'<sub>c</sub> s<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + q (N'<sub>q</sub> &ndash; 1) s<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N'<sub>&gamma;</sub> s<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W']}</b>"
            )
        story.append(Paragraph(formula_str, styles["BodyJustified"]))
        story.append(Spacer(1, 6))

        footing_label = "Raft" if calc["footing_type"] == "raft" else "Isolated"
        shape_label = calc["shape"].capitalize() if calc["shape"] else "-"
        alpha_str = _fmt_g(calc["alpha"])

        param_table_rows = [
            [Paragraph("<b>Description</b>", styles["TableHeaderCenter"]), Paragraph("<b>Unit</b>", styles["TableHeaderCenter"]), Paragraph("<b>Value</b>", styles["TableHeaderCenter"])],
            [Paragraph("Type of open foundation", styles["TableCellLeft"]), Paragraph("-", styles["TableCellCenter"]), Paragraph(footing_label, styles["TableCellCenter"])],
            [Paragraph("Shape of open foundation", styles["TableCellLeft"]), Paragraph("-", styles["TableCellCenter"]), Paragraph(shape_label, styles["TableCellCenter"])],
            [Paragraph("Width of foundation (B)", styles["TableCellLeft"]), Paragraph("m", styles["TableCellCenter"]), Paragraph(_fmt_num(c_b, 2), styles["TableCellCenter"])],
            [Paragraph("Length of foundation (L)", styles["TableCellLeft"]), Paragraph("m", styles["TableCellCenter"]), Paragraph(_fmt_num(c_l, 2), styles["TableCellCenter"])],
            [Paragraph("Angle of inclination of open foundation (&alpha;)", styles["TableCellLeft"]), Paragraph("Deg", styles["TableCellCenter"]), Paragraph(alpha_str, styles["TableCellCenter"])],
            [Paragraph("Depth of base of open foundation below the scour level(D<sub>f</sub>)", styles["TableCellLeft"]), Paragraph("m", styles["TableCellCenter"]), Paragraph(_fmt_num(c_df, 2), styles["TableCellCenter"])],
            [Paragraph("Cohesion of bearing soil (C)", styles["TableCellLeft"]), Paragraph("kN/m&sup2;", styles["TableCellCenter"]), Paragraph(c_c_str, styles["TableCellCenter"])],
            [Paragraph("Angle of internal friction of bearing soil considered (&phi;)", styles["TableCellLeft"]), Paragraph("Deg", styles["TableCellCenter"]), Paragraph(c_phi_str, styles["TableCellCenter"])],
            [Paragraph("Reduced Angle of internal friction of bearing soil considered (&Oslash;')", styles["TableCellLeft"]), Paragraph("Deg", styles["TableCellCenter"]), Paragraph(_fmt_num(calc["phi_prime"], 2), styles["TableCellCenter"])],
            [Paragraph("Bulk unit weight of bearing soil layer (&gamma;)", styles["TableCellLeft"]), Paragraph("kN/m&sup3;", styles["TableCellCenter"]), Paragraph(c_gamma_str, styles["TableCellCenter"])],
            [Paragraph("Effective unit weight of bearing soil layer (&gamma;<sub>sub</sub>)", styles["TableCellLeft"]), Paragraph("kN/m&sup3;", styles["TableCellCenter"]), Paragraph(_fmt_num(calc["gamma_sub"], 2), styles["TableCellCenter"])],
            [Paragraph("Effective overburden pressure at base of foundation (q)", styles["TableCellLeft"]), Paragraph("kN/m&sup2;", styles["TableCellCenter"]), Paragraph(_fmt_num(calc["q"], 2), styles["TableCellCenter"])],
        ]
        t_param = Table(param_table_rows, colWidths=[330, 80, 110])
        t_param.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), GRAY_BG),
            ("BOX", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, BORDER_BLACK),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 2.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
        ]))
        story.append(t_param)
        story.append(PageBreak())

        # Page 2 of Soil Sample Calculation: Bearing Capacity, Shape, Depth & Inclination Factors + qd/qs + Settlement Criteria
        story.append(Spacer(1, 4))

        fos_str = _fmt_g(c_fos)
        w_prime_str = _fmt_g(c_w_prime)
        qd_str = _fmt_num(c_qd, 2)
        qs_str = _fmt_num(c_qs, 2)

        if regime == "local":
            qd_eq_html = "2/3 C N'<sub>c</sub> S<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + q (N'<sub>q</sub> &ndash; 1) S<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N'<sub>&gamma;</sub> S<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W'"
        elif regime == "general":
            qd_eq_html = "C N<sub>c</sub> S<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + q (N<sub>q</sub> &ndash; 1) S<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N<sub>&gamma;</sub> S<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W'"
        else:
            qd_eq_html = (
                "1/2 {[C N<sub>c</sub> S<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + q (N<sub>q</sub> &ndash; 1) S<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N<sub>&gamma;</sub> S<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W'] +<br/>"
                "[2/3 C N'<sub>c</sub> S<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + q (N'<sub>q</sub> &ndash; 1) S<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N'<sub>&gamma;</sub> S<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W']}"
            )

        factor_rows = [
            [Paragraph("As per IS: 6403, Table 1, Bearing Capacity Factors", factor_heading_style), "", "", "", "", ""],
            [
                Paragraph("N<sub>c</sub>", factor_sym_style),
                Paragraph("=", factor_val_style),
                Paragraph(_fmt_num(calc["nc"], 3), factor_val_style),
                Paragraph("N'<sub>c</sub>", factor_sym_style),
                Paragraph("=", factor_val_style),
                Paragraph(_fmt_num(calc["nc_p"], 3), factor_val_style),
            ],
            [
                Paragraph("N<sub>q</sub>", factor_sym_style),
                Paragraph("=", factor_val_style),
                Paragraph(_fmt_num(calc["nq"], 3), factor_val_style),
                Paragraph("N'<sub>q</sub>", factor_sym_style),
                Paragraph("=", factor_val_style),
                Paragraph(_fmt_num(calc["nq_p"], 3), factor_val_style),
            ],
            [
                Paragraph("N<sub>&gamma;</sub>", factor_sym_style),
                Paragraph("=", factor_val_style),
                Paragraph(_fmt_num(calc["ng"], 3), factor_val_style),
                Paragraph("N'<sub>&gamma;</sub>", factor_sym_style),
                Paragraph("=", factor_val_style),
                Paragraph(_fmt_num(calc["ng_p"], 3), factor_val_style),
            ],
            [Paragraph("As per IS: 6403, Table 2, Shape Factors", factor_heading_style), "", "", "", "", ""],
            [Paragraph("S<sub>c</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["sc"], 3), factor_val_style), "", "", ""],
            [Paragraph("S<sub>q</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["sq"], 3), factor_val_style), "", "", ""],
            [Paragraph("S<sub>&gamma;</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["sg"], 3), factor_val_style), "", "", ""],
            [Paragraph("As per IS: 6403, Clause 5.1.2.2, Depth Factor", factor_heading_style), "", "", "", "", ""],
            [Paragraph("d<sub>c</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["dc"], 3), factor_val_style), "", "", ""],
            [Paragraph("d<sub>q</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["dq"], 3), factor_val_style), "", "", ""],
            [Paragraph("d<sub>&gamma;</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["dg"], 3), factor_val_style), "", "", ""],
            [Paragraph("As per IS: 6403, Clause 5.1.2.3, Inclination Factors", factor_heading_style), "", "", "", "", ""],
            [Paragraph("i<sub>c</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["ic"], 3), factor_val_style), "", "", ""],
            [Paragraph("i<sub>q</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["iq"], 3), factor_val_style), "", "", ""],
            [Paragraph("i<sub>&gamma;</sub>", factor_sym_style), Paragraph("=", factor_val_style), Paragraph(_fmt_num(calc["ig"], 3), factor_val_style), "", "", ""],
            [Paragraph("Water Table Correction Factor W'", factor_left_style), Paragraph("=", factor_val_style), Paragraph(w_prime_str, factor_val_style), "", "", ""],
            [Paragraph("Factor of Safety", factor_left_style), Paragraph("=", factor_val_style), Paragraph(fos_str, factor_val_style), "", "", ""],
            [Paragraph("<b>q<sub>d</sub></b>", factor_sym_bold_style), Paragraph("=", factor_val_style), Paragraph(qd_eq_html, factor_left_style), "", "", ""],
            ["", Paragraph("=", factor_val_style), Paragraph(f"{qd_str} / {fos_str}", factor_left_style), "", "", ""],
            ["", Paragraph("=", factor_val_style), Paragraph(f"<b>{qs_str}{' kN/m&sup2;' if c_qs is not None else ''}</b>", factor_left_style), "", "", ""],
        ]

        t_factors = Table(factor_rows, colWidths=[150, 24, 106, 95, 24, 121], hAlign="LEFT")
        t_factors.setStyle(
            TableStyle([
                ("SPAN", (0, 0), (5, 0)),
                ("SPAN", (0, 4), (5, 4)),
                ("SPAN", (0, 8), (5, 8)),
                ("SPAN", (0, 12), (5, 12)),
                ("SPAN", (2, 18), (5, 18)),
                ("SPAN", (2, 19), (5, 19)),
                ("SPAN", (2, 20), (5, 20)),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 2),
                ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 2.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
                ("TOPPADDING", (0, 4), (5, 4), 5),
                ("TOPPADDING", (0, 8), (5, 8), 5),
                ("TOPPADDING", (0, 12), (5, 12), 5),
                ("TOPPADDING", (0, 16), (5, 16), 5),
                ("TOPPADDING", (0, 18), (5, 18), 5),
            ])
        )
        story.append(t_factors)
        story.append(Spacer(1, 10))

        story.append(Paragraph("<u><b>BEARING CAPACITY BASED ON SETTLEMENT CRITERIA AS PER IS:8009-I</b></u>", styles["SectionHeading"]))
        sf_m_str = _fmt_num(calc["sf"], 4)
        sf_mm_str = _fmt_num(calc["sf"] * 1000.0 if calc["sf"] is not None else None, 2, " mm")
        settle_rows = [
            [Paragraph("Settlement in meter per unit pressure (kg/cm&sup2;)", styles["TableCellLeft"]), Paragraph(f"= {sf_m_str} &nbsp;&nbsp;(Fig.9 of IS:8009-1)", styles["TableCellLeft"])],
            ["", Paragraph(f"= {sf_mm_str}", styles["TableCellLeft"])],
            [Paragraph("D/&radic;(LB)", styles["TableCellLeft"]), Paragraph(f"= {_fmt_num(calc['d_over_sqrt_lb'], 2)}", styles["TableCellLeft"])],
            [Paragraph("L/B", styles["TableCellLeft"]), Paragraph(f"= {_fmt_num(calc['l_over_b'], 2)}", styles["TableCellLeft"])],
            [Paragraph("Rigidity factor", styles["TableCellLeft"]), Paragraph(f"= {_fmt_num(calc['rigidity'], 2)} &nbsp;&nbsp;(clause 9.5.2 of IS 8009-1)", styles["TableCellLeft"])],
            [Paragraph("Depth Factor", styles["TableCellLeft"]), Paragraph(f"= {_fmt_num(calc['if_val'], 2)} &nbsp;&nbsp;(clause 9.5.2 of IS 8009-1, Fig12)", styles["TableCellLeft"])],
            [Paragraph("Corrected settlement", styles["TableCellLeft"]), Paragraph(f"= {_fmt_num(calc['si_mm'], 2, ' mm')}", styles["TableCellLeft"])],
            [Paragraph(f"<b>Bearing pressure for {calc['allow_s_mm']}mm settlement</b>", styles["TableCellBoldLeft"]), Paragraph(f"= <b>{_fmt_num(c_qa, 2, ' kN/m&sup2;')}</b>", styles["TableCellBoldLeft"])],
        ]
        t_settle = Table(settle_rows, colWidths=[240, 280])
        t_settle.setStyle(TableStyle([
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ("TOPPADDING", (0, 0), (-1, -1), 2),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
        ]))
        story.append(t_settle)

    # -------------------------------------------------------------
    # ANNEXURE IV: UPLOADED SAMPLE / CORE & SITE PHOTOGRAPHS (2 PER PAGE)
    # -------------------------------------------------------------
    if has_site_photos:
        story.append(PageBreak())
        story.append(Spacer(1, 200))
        story.append(Paragraph("ANNEXURE IV", styles["DividerTitle"]))
        story.append(Paragraph("(Sample/ Core &amp; Site Photographs)", styles["DividerSubtitle"]))
        story.append(PageBreak())

        total_photos = len(decoded_site_photos)
        for page_start in range(0, total_photos, 2):
            page_chunk = decoded_site_photos[page_start:page_start + 2]
            story.append(Spacer(1, 6))
            for offset, photo_entry in enumerate(page_chunk):
                fig_num = page_start + offset + 1
                story.append(build_site_photo_slot_flowable(photo_entry, fig_num, styles))
                if offset == 0 and len(page_chunk) == 2:
                    story.append(Spacer(1, 10))
            if page_start + 2 < total_photos:
                story.append(PageBreak())

    def canvas_maker(*args, **kwargs):
        c = MasterReportCanvas(*args, **kwargs)
        c.project_name = project_name
        c.location = location
        c.report_id = report_id
        return c

    doc.build(story, canvasmaker=canvas_maker)
    return buffer.getvalue()
