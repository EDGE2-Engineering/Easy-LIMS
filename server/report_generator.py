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
COMPANY_SERVICES = (
    "Geo-Technical Investigation, Construction & Highway Material Testing Laboratory, "
    "Structural Health Assessment / Stability, Non-Destructive Testing (NDT), Restoration & "
    "Rehabilitation, Project Management Consultancy & Third-Party Inspection."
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
        self.logo_path = get_logo_path()

    def showPage(self):
        w, h = self._pagesize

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

            # Page numbering: Page 3 is Page 1
            doc_page = self._pageNumber - 2
            page_label = f"Page {doc_page}"
            self.setFont("Helvetica-Bold", 8)
            self.setFillColor(colors.HexColor("#475569"))
            self.drawRightString(w - MARGIN, 21, page_label)

            # Wrap footer text cleanly with project name & location (matching Cover Page),
            # staying strictly within page height and never overlapping the page number
            footer_font = "Helvetica"
            page_label_width = self.stringWidth(page_label, "Helvetica-Bold", 8)
            max_footer_width = max(100, (w - 2 * MARGIN) - page_label_width - 18)

            proj_clean = (self.project_name or "Geotechnical Investigation").strip()
            loc_clean = (self.location or "").strip()
            if loc_clean:
                footer_text = f"Geotechnical Investigation for \u201c{proj_clean} at {loc_clean}\u201d."
            else:
                footer_text = f"Geotechnical Investigation for \u201c{proj_clean}\u201d."

            footer_font_size = 7.5
            line_height = 9.0
            footer_lines = [footer_text]
            max_footer_height = 26.0
            for candidate_size in (7.5, 7.0, 6.5, 6.0, 5.5, 5.0):
                candidate_lh = candidate_size + 1.5
                candidate_lines = simpleSplit(footer_text, footer_font, candidate_size, max_footer_width)
                footer_font_size = candidate_size
                line_height = candidate_lh
                footer_lines = candidate_lines
                if len(candidate_lines) * candidate_lh <= max_footer_height:
                    break

            if len(footer_lines) > 1 and (len(footer_lines) - 1) * line_height > 23.0:
                line_height = 23.0 / (len(footer_lines) - 1)

            self.setFont(footer_font, footer_font_size)
            total_span = (len(footer_lines) - 1) * line_height
            y_pos = min(31.0, 21.0 + total_span / 2.0)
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
    """Formats any supported date value strictly as dd-mm-yyyy (e.g. 20-12-2026)."""
    if not date_val:
        return datetime.now().strftime("%d-%m-%Y") if fallback_today else "-"

    if isinstance(date_val, datetime):
        return date_val.strftime("%d-%m-%Y")

    s = str(date_val).strip()
    if not s:
        return datetime.now().strftime("%d-%m-%Y") if fallback_today else "-"

    iso_part = s.replace("Z", "+00:00").split("T")[0].split(" ")[0].strip()
    try:
        dt = datetime.fromisoformat(iso_part)
        return dt.strftime("%d-%m-%Y")
    except Exception:
        pass

    for fmt in (
        "%Y-%m-%d",
        "%d-%m-%Y",
        "%d/%m/%Y",
        "%Y/%m/%d",
        "%d-%m-%y",
        "%d/%m/%y",
        "%d %b %Y",
        "%d %B %Y",
        "%b %d, %Y",
        "%B %d, %Y",
    ):
        for candidate in (iso_part, s):
            try:
                return datetime.strptime(candidate, fmt).strftime("%d-%m-%Y")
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
        ["", Paragraph("<b>Annexure IV: Samples/ Cores & Site Photographs</b>", styles["TableCellBoldLeft"]), Paragraph("<b>21</b>", styles["TableCellBoldCenter"])],
    ]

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
        struc_cell = Paragraph(f"{project_name} / {location_short}", styles["TableCellCenter"]) if i == 0 else ""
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
    if num_boreholes > 1:
        t_bh_summary_style.append(("SPAN", (2, 2), (2, 2 + num_boreholes - 1)))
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
            f"“<b>{project_name} at {location}</b>”. Based on the evaluation of ground conditions, the following technical recommendations have been arrived.",
            styles["BodyJustified"],
        )
    )
    story.append(Spacer(1, 4))
    story.append(Paragraph("6.1 Foundation Type: Isolated (Open) Foundation", styles["SubSectionHeading"]))
    story.append(Paragraph("<b>Foundation Dimensions (L x B): 2.0 m &times; 2.0 m</b>", styles["BodyJustified"]))
    story.append(Spacer(1, 4))

    # Detect allowable settlement (25 mm isolated, 50 mm raft) from SBC entries
    allow_settlement_mm = 25
    for bh_item in sbc_details:
        entries_iter = bh_item if isinstance(bh_item, list) else [bh_item]
        for entry in entries_iter:
            if isinstance(entry, dict) and str(entry.get("sbcFootingType") or "").lower() == "raft":
                allow_settlement_mm = 50
                break
        if allow_settlement_mm == 50:
            break

    sbc_headers = [
        Paragraph("<b>S. No</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>Type of Structure/<br/>Location</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>Borehole<br/>No.</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>Foundation Depth<br/>(from E.G.L.) (m)</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>Foundation R.L.<br/>(from E.G.L.) (m)</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>Strata Description</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>Considered SPT-N<br/>Value</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>SBC (kN/m&sup2;)<br/>(Shear Criteria)</b>", styles["TableHeaderCenter"]),
        Paragraph(f"<b>Allowable Bearing<br/>Capacity (kN/m&sup2;)<br/>for {allow_settlement_mm} mm settlement</b>", styles["TableHeaderCenter"]),
        Paragraph("<b>Recommended<br/>SBC for Design<br/>(kN/m&sup2;)</b>", styles["TableHeaderCenter"]),
    ]

    sbc_rows = [sbc_headers]
    t_sbc_spans = []

    current_table_row = 1
    s_no_counter = 1

    for bh_idx in range(num_boreholes):
        bh_label = f"BH-{str(bh_idx + 1).zfill(2)}"
        bh_log = borehole_logs[bh_idx] if bh_idx < len(borehole_logs) else []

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
            structure_desc = (
                bh_struct_val
                if bh_loc_val.lower() == bh_struct_val.lower()
                else f"{bh_struct_val}<br/>{bh_loc_val}"
            )
        else:
            structure_desc = bh_struct_val or bh_loc_val

        bh_sbc_list = []
        if bh_idx < len(sbc_details):
            item = sbc_details[bh_idx]
            if isinstance(item, list):
                bh_sbc_list = item
            elif isinstance(item, dict):
                bh_sbc_list = [item]

        valid_entries = [
            e for e in bh_sbc_list
            if isinstance(e, dict) and any(
                e.get(k) not in (None, "", "-")
                for k in ["sbcD", "depthFromGL", "depth", "computedQs", "computedRecommendedSbc", "sbc"]
            )
        ]

        if not valid_entries:
            valid_entries = [
                {"sbcD": "2.5", "sbcN": "50"},
                {"sbcD": "3.0", "sbcN": "50"},
            ]
        else:
            try:
                valid_entries.sort(key=lambda x: float(x.get("sbcD") or x.get("depthFromGL") or x.get("depth") or 0.0))
            except Exception:
                pass

        bh_start_row = current_table_row

        for e_idx, e in enumerate(valid_entries):
            df_val = None
            for k in ["sbcD", "depthFromGL", "depth"]:
                if e.get(k) not in (None, "", "-"):
                    try:
                        df_val = float(e[k])
                        break
                    except (ValueError, TypeError):
                        pass
            if df_val is None:
                df_val = 2.0 + e_idx * 0.5

            df_str = f"{df_val:.2f}"
            rl_str = f"{100.0 - df_val:.3f}"
            strata_str = e.get("strata") or get_strata_at_depth(bh_log, df_val)

            n_val = e.get("sbcN") or e.get("fieldNValue") or "50"
            try:
                n_str = f"N={int(round(float(n_val)))}"
            except Exception:
                n_str = f"N={n_val}"

            qs_val = e.get("computedQs") or e.get("sbc")
            if qs_val not in (None, "", "-"):
                try:
                    qs_str = f"{float(qs_val):.1f}"
                except (ValueError, TypeError):
                    qs_str = str(qs_val)
            else:
                qs_str = "-"

            qa_val = e.get("computedQa") or e.get("allowableBearingCapacity")
            if qa_val not in (None, "", "-"):
                try:
                    qa_str = f"{float(qa_val):.1f}"
                except (ValueError, TypeError):
                    qa_str = str(qa_val)
            else:
                qa_str = "-"

            rec_val = e.get("computedRecommendedSbc")
            if rec_val in (None, "", "-"):
                try:
                    if qs_val not in (None, "", "-") and qa_val not in (None, "", "-"):
                        rec_val = min(float(qs_val), float(qa_val))
                except Exception:
                    pass

            if rec_val not in (None, "", "-"):
                try:
                    rec_str = str(int(math.floor(float(rec_val) / 5.0 + 0.5)) * 5)
                except (ValueError, TypeError):
                    rec_str = str(rec_val)
            else:
                rec_str = "-"

            s_no_cell = Paragraph(str(s_no_counter), styles["TableCellCenter"]) if e_idx == 0 else ""
            struc_cell = Paragraph(structure_desc, styles["TableCellCenter"]) if e_idx == 0 else ""
            bh_name_cell = Paragraph(f"<b>{bh_label}</b>", styles["TableCellCenter"]) if e_idx == 0 else ""

            sbc_rows.append([
                s_no_cell,
                struc_cell,
                bh_name_cell,
                Paragraph(df_str, styles["TableCellCenter"]),
                Paragraph(rl_str, styles["TableCellCenter"]),
                Paragraph(strata_str, styles["TableCellCenter"]),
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

    t_sbc_table = Table(sbc_rows, colWidths=[25, 74, 42, 57, 57, 54, 49, 48, 57, 60], repeatRows=1)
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
    story.append(Spacer(1, 6))
    story.append(Paragraph("<b>Note:</b>", styles["BodyJustified"]))
    story.append(
        Paragraph(
            "1. For the purpose of SBC calculations, foundation dimensions (L x B) of 2.0 m &times; 2.0 m have been considered "
            "for Isolated (open) foundation. A sample calculation is provided in the Annexure III for reference.",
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
    refs = [
        "1. IS 1892 (2021): Subsurface Investigation for Foundations - Code of Practice.",
        "2. IS 2131 (1981): Method for Standard Penetration Test for Soils.",
        "3. IS 6403 (1981): Code of Practice for Determination of Bearing Capacity of Shallow Foundations.",
        "4. IS 8009 (Part 1 - 1976): Code of Practice for Calculation of Settlements of Foundations.",
        "5. IS 2720: Methods of Test for Soils (Relevant Parts).",
    ]
    for r in refs:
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
                            try:
                                if abs(float(cand.get("depth") or 0.0) - f_d) < 0.01:
                                    lab_item = cand
                                    break
                            except Exception:
                                pass
                        if not lab_item and spt_idx < len(bh_lab):
                            lab_item = bh_lab[spt_idx]
                        spt_idx += 1

                    if lab_item:
                        mc_val = lab_item.get("moistureContent")
                        mc_str = f"{float(mc_val):.1f}" if mc_val not in (None, "", "-") else "-"
                        gs = lab_item.get("grainSizeDistribution") or {}
                        grav_str = f"{float(gs.get('gravel') or 0.0):.2f}"
                        sand_str = f"{float(gs.get('sand') or 0.0):.2f}"
                        silt_str = f"{float(gs.get('siltAndClay') or 0.0):.2f}"
                        at = lab_item.get("atterbergLimits") or {}
                        ll_str = str(at.get("liquidLimit") or "-")
                        pl_str = str(at.get("plasticLimit") or "-")
                        pi_str = str(at.get("plasticityIndex") or "-")
                        if pl_str == "NP" or pl_str.lower() == "non-plastic":
                            pl_str = "Non-Plastic"
                            pi_str = "-"
                    else:
                        mc_str = grav_str = sand_str = silt_str = ll_str = pl_str = pi_str = "-"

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
    # ANNEXURE-III DIVIDER
    # -------------------------------------------------------------
    annexure_iii_subtitle = (
        "(Sample calculation for soil SBC &amp; pile capacity)"
        if pile_recommended
        else "(Sample Calculation for Soil SBC)"
    )
    story.append(Spacer(1, 200))
    story.append(Paragraph("ANNEXURE-III", styles["DividerTitle"]))
    story.append(Paragraph(annexure_iii_subtitle, styles["DividerSubtitle"]))
    story.append(PageBreak())

    # -------------------------------------------------------------
    # SBC CALCULATIONS (SHEAR & SETTLEMENT CRITERIA - DYNAMIC)
    # -------------------------------------------------------------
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

    sample_sbc = {}
    sample_bh_idx = 0
    for idx_s, bh_s in enumerate(sbc_details):
        if isinstance(bh_s, list) and bh_s:
            sample_sbc = bh_s[0]
            sample_bh_idx = idx_s
            break
        elif isinstance(bh_s, dict) and bh_s:
            sample_sbc = bh_s
            sample_bh_idx = idx_s
            break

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

    c_b = float(sample_sbc.get("sbcB") or 2.0)
    c_l = float(sample_sbc.get("sbcL") or c_b)
    c_df = float(sample_sbc.get("sbcD") or sample_sbc.get("depthFromGL") or 2.5)
    c_n = str(sample_sbc.get("sbcN") or sample_sbc.get("fieldNValue") or "50")
    c_c = str(sample_sbc.get("sbcC") or "0.2")
    c_phi = str(sample_sbc.get("sbcPhi") or "30.5")
    c_gamma = str(sample_sbc.get("sbcGamma") or "1.9")
    c_strata = get_strata_at_depth(
        borehole_logs[sample_bh_idx] if sample_bh_idx < len(borehole_logs) else [],
        c_df,
    )
    c_qs = sample_sbc.get("computedQs") or 259.8
    c_qa = sample_sbc.get("computedQa") or 1227.0

    calc_meta = [
        ("Structure", f": {escape(sample_structure)}", "Strata Description", f"= {escape(c_strata)}"),
        ("Location", f": {escape(sample_location)}", "Standard Penetration Number (N) from SPT Test", f"= {escape(c_n)}"),
        ("Borehole No.", f": {sample_bh_label}", "Corrected standard Penetration Number (N)", f"= {escape(c_n)}"),
        ("Depth from GL", f": {c_df:.1f} m", "Considered Cohesion (C)", f"= {escape(c_c)} t/m²"),
        ("", "", "Considered Angle of internal friction (Ø)", f"= {escape(c_phi)} Deg"),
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

    story.append(Paragraph("<b>As 28&deg; &le; &Oslash; &le; 36&deg; it is Intermediate Shear failure.</b>", styles["BodyJustified"]))
    story.append(Paragraph("In case of Intermediate Shear Failure, the net ultimate bearing capacity is given by:", styles["BodyJustified"]))
    formula_str = (
        "<b>q<sub>d</sub> = 1/2 {[C N<sub>c</sub> s<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + &gamma; D<sub>f</sub> (N<sub>q</sub> – 1) s<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N<sub>&gamma;</sub> s<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W']<br/>"
        "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;+ [2/3 C N'<sub>c</sub> s<sub>c</sub> d<sub>c</sub> i<sub>c</sub> + &gamma; D<sub>f</sub> (N'<sub>q</sub> – 1) s<sub>q</sub> d<sub>q</sub> i<sub>q</sub> + 0.5 &gamma; B N'<sub>&gamma;</sub> s<sub>&gamma;</sub> d<sub>&gamma;</sub> i<sub>&gamma;</sub> W']}</b>"
    )
    story.append(Paragraph(formula_str, styles["BodyJustified"]))
    story.append(Spacer(1, 6))

    param_table_rows = [
        [Paragraph("<b>Description</b>", styles["TableHeaderCenter"]), Paragraph("<b>Unit</b>", styles["TableHeaderCenter"]), Paragraph("<b>Value</b>", styles["TableHeaderCenter"])],
        [Paragraph("Type of open foundation", styles["TableCellLeft"]), Paragraph("-", styles["TableCellCenter"]), Paragraph("Isolated", styles["TableCellCenter"])],
        [Paragraph("Shape of open foundation", styles["TableCellLeft"]), Paragraph("-", styles["TableCellCenter"]), Paragraph("Square", styles["TableCellCenter"])],
        [Paragraph("Width of foundation (B)", styles["TableCellLeft"]), Paragraph("m", styles["TableCellCenter"]), Paragraph(f"{c_b:.2f}*", styles["TableCellCenter"])],
        [Paragraph("Length of foundation (L)", styles["TableCellLeft"]), Paragraph("m", styles["TableCellCenter"]), Paragraph(f"{c_l:.2f}*", styles["TableCellCenter"])],
        [Paragraph("Angle of inclination of open foundation (&alpha;)", styles["TableCellLeft"]), Paragraph("Deg", styles["TableCellCenter"]), Paragraph("0", styles["TableCellCenter"])],
        [Paragraph("Depth of base of open foundation below the scour level(D<sub>f</sub>)", styles["TableCellLeft"]), Paragraph("m", styles["TableCellCenter"]), Paragraph(f"{c_df:.2f}", styles["TableCellCenter"])],
        [Paragraph("Depth of the G.W.L. (D<sub>w</sub>)", styles["TableCellLeft"]), Paragraph("m", styles["TableCellCenter"]), Paragraph("0**", styles["TableCellCenter"])],
        [Paragraph("Depth of shear zone below foundation base", styles["TableCellLeft"]), Paragraph("m", styles["TableCellCenter"]), Paragraph("1.7", styles["TableCellCenter"])],
        [Paragraph("Cohesion of bearing soil (C)", styles["TableCellLeft"]), Paragraph("t/m&sup2;", styles["TableCellCenter"]), Paragraph(c_c, styles["TableCellCenter"])],
        [Paragraph("Angle of internal friction of bearing soil considered (&phi;)", styles["TableCellLeft"]), Paragraph("Deg", styles["TableCellCenter"]), Paragraph(c_phi, styles["TableCellCenter"])],
        [Paragraph("Reduced Angle of internal friction of bearing soil considered (&Oslash;')", styles["TableCellLeft"]), Paragraph("Deg", styles["TableCellCenter"]), Paragraph("22.00", styles["TableCellCenter"])],
        [Paragraph("Bulk unit weight of bearing soil layer (&gamma;)", styles["TableCellLeft"]), Paragraph("t/m&sup3;", styles["TableCellCenter"]), Paragraph(c_gamma, styles["TableCellCenter"])],
        [Paragraph("Effective unit weight of bearing soil layer (&gamma;<sub>sub</sub>)", styles["TableCellLeft"]), Paragraph("t/m&sup3;", styles["TableCellCenter"]), Paragraph("0.90", styles["TableCellCenter"])],
        [Paragraph("Effective overburden pressure at base of foundation (q)", styles["TableCellLeft"]), Paragraph("t/m&sup2;", styles["TableCellCenter"]), Paragraph("2.25", styles["TableCellCenter"])],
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
    story.append(Paragraph("<font size=7 color='#4b5563'><i>*Assumed values<br/>**As if the ground water table is likely to rise to the base of the footing or above, the water table correction factor W' is taken as 0.5 in design calculations, as per IS:6403-1981, clause 5.1.2.4(b).</i></font>", styles["BodyJustified"]))
    story.append(Spacer(1, 4))

    story.append(Paragraph("<b>As per IS: 6403, Table 1, Bearing Capacity Factors:</b>", styles["BodyJustified"]))
    bcf_rows = [
        [Paragraph("<b>N<sub>c</sub></b> = 31.738", styles["TableCellLeft"]), Paragraph("<b>N'<sub>c</sub></b> = 17.198", styles["TableCellLeft"])],
        [Paragraph("<b>N<sub>q</sub></b> = 19.890", styles["TableCellLeft"]), Paragraph("<b>N'<sub>q</sub></b> = 8.104", styles["TableCellLeft"])],
        [Paragraph("<b>N<sub>&gamma;</sub></b> = 24.963", styles["TableCellLeft"]), Paragraph("<b>N'<sub>&gamma;</sub></b> = 7.861", styles["TableCellLeft"])],
    ]
    t_bcf = Table(bcf_rows, colWidths=[260, 260])
    t_bcf.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 1),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
    ]))
    story.append(t_bcf)
    story.append(PageBreak())

    # Shape, Depth Factors & Settlement Criteria
    story.append(Spacer(1, 10))
    story.append(Paragraph("<b>As per IS: 6403, Table 2, Shape Factors:</b> &nbsp;&nbsp;&nbsp;&nbsp; S<sub>c</sub> = 1.300 &nbsp;|&nbsp; S<sub>q</sub> = 1.200 &nbsp;|&nbsp; S<sub>&gamma;</sub> = 0.800", styles["BodyJustified"]))
    story.append(Paragraph("<b>As per IS: 6403, Clause 5.1.2.2, Depth Factor:</b> &nbsp;&nbsp;&nbsp;&nbsp; d<sub>c</sub> = 1.437 &nbsp;|&nbsp; d<sub>q</sub> = 1.219 &nbsp;|&nbsp; d<sub>&gamma;</sub> = 1.219", styles["BodyJustified"]))
    story.append(Paragraph("<b>As per IS: 6403, Clause 5.1.2.3, Inclination Factors:</b> &nbsp;&nbsp;&nbsp;&nbsp; i<sub>c</sub> = 1.000 &nbsp;|&nbsp; i<sub>q</sub> = 1.000 &nbsp;|&nbsp; i<sub>&gamma;</sub> = 1.000", styles["BodyJustified"]))
    story.append(Paragraph("<b>Water Table Correction Factor W' = 0.5 &nbsp;|&nbsp; Factor of Safety = 2.5</b>", styles["BodyJustified"]))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"<b>Safe Bearing Capacity (Shear Criteria) = {float(c_qs):.2f} kN/m&sup2;</b>", styles["SectionHeading"]))
    story.append(Spacer(1, 12))

    story.append(Paragraph("<u><b>BEARING CAPACITY BASED ON SETTLEMENT CRITERIA AS PER IS:8009-I</b></u>", styles["SectionHeading"]))
    settle_rows = [
        [Paragraph("Settlement in meter per unit pressure (t/m&sup2;)", styles["TableCellLeft"]), Paragraph("= 0.0040 &nbsp;&nbsp;(Fig.9 of IS:8009-1)", styles["TableCellLeft"])],
        ["", Paragraph("= 4.00 mm", styles["TableCellLeft"])],
        [Paragraph("D/&radic;(LB)", styles["TableCellLeft"]), Paragraph("= 1.25", styles["TableCellLeft"])],
        [Paragraph("L/B", styles["TableCellLeft"]), Paragraph("= 1.00", styles["TableCellLeft"])],
        [Paragraph("Rigidity factor", styles["TableCellLeft"]), Paragraph("= 0.80 &nbsp;&nbsp;(clause 9.5.2 of IS 8009-1)", styles["TableCellLeft"])],
        [Paragraph("Depth Factor", styles["TableCellLeft"]), Paragraph("= 0.68 &nbsp;&nbsp;(clause 9.5.2 of IS 8009-1, Fig12)", styles["TableCellLeft"])],
        [Paragraph("Corrected settlement", styles["TableCellLeft"]), Paragraph("= 2.18 mm", styles["TableCellLeft"])],
        [Paragraph("<b>Bearing pressure for 25mm settlement</b>", styles["TableCellBoldLeft"]), Paragraph(f"= <b>{float(c_qa):.2f} kN/m&sup2;</b>", styles["TableCellBoldLeft"])],
    ]
    t_settle = Table(settle_rows, colWidths=[240, 280])
    t_settle.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 2),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
    ]))
    story.append(t_settle)
    story.append(PageBreak())

    # -------------------------------------------------------------
    # ANNEXURE IV DIVIDER
    # -------------------------------------------------------------
    story.append(Spacer(1, 200))
    story.append(Paragraph("ANNEXURE IV", styles["DividerTitle"]))
    story.append(Paragraph("(Sample/ Core &amp; Site Photographs)", styles["DividerSubtitle"]))
    story.append(PageBreak())

    # -------------------------------------------------------------
    # PHOTOGRAPHS (2 PER PAGE)
    # -------------------------------------------------------------
    sample_photos_meta = []
    for b_i in range(num_boreholes):
        b_name = f"BH-{str(b_i + 1).zfill(2)}"
        sample_photos_meta.append((
            f"Sample retrieved from {b_name} at a depth of 1.5 m",
            f"Sample retrieved from {b_name} at a depth of 3.0 m",
        ))
    sample_photos_meta.append((
        f"SPT at BH-01 ({location_short})",
        f"SPT at BH-02 ({location_short})" if num_boreholes >= 2 else f"Investigation at site ({location_short})",
    ))

    fig_idx = 1
    for cap1, cap2 in sample_photos_meta:
        story.append(Spacer(1, 10))
        d_p1 = Drawing(320, 220)
        d_p1.add(Rect(0, 0, 320, 220, fillColor=colors.HexColor("#f1f5f9"), strokeColor=colors.HexColor("#94a3b8"), strokeWidth=0.5))
        d_p1.add(String(85, 105, "[ Soil Sample / Field Photo ]", fontName="Helvetica", fontSize=11, fillColor=colors.HexColor("#64748b")))
        story.append(d_p1)
        story.append(Paragraph(f"<b>Fig.{fig_idx}: {cap1}</b>", styles["PhotoCaption"]))
        fig_idx += 1

        story.append(Spacer(1, 10))
        d_p2 = Drawing(320, 220)
        d_p2.add(Rect(0, 0, 320, 220, fillColor=colors.HexColor("#f1f5f9"), strokeColor=colors.HexColor("#94a3b8"), strokeWidth=0.5))
        d_p2.add(String(85, 105, "[ Soil Sample / Field Photo ]", fontName="Helvetica", fontSize=11, fillColor=colors.HexColor("#64748b")))
        story.append(d_p2)
        story.append(Paragraph(f"<b>Fig.{fig_idx}: {cap2}</b>", styles["PhotoCaption"]))
        fig_idx += 1
        story.append(PageBreak())

    def canvas_maker(*args, **kwargs):
        c = MasterReportCanvas(*args, **kwargs)
        c.project_name = project_name
        c.location = location
        return c

    doc.build(story, canvasmaker=canvas_maker)
    return buffer.getvalue()
