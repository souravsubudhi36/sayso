"""Generate IS 14665 compliant PDF service report from structured capture data."""

import io
from datetime import datetime
from typing import Any, Optional

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Table, TableStyle, Paragraph,
    Spacer, HRFlowable
)


def _val(data: dict, *keys, default="—") -> str:
    v = data
    for k in keys:
        if not isinstance(v, dict):
            return default
        v = v.get(k)
    if v is None:
        return default
    if isinstance(v, bool):
        return "Yes" if v else "No"
    return str(v)


def generate_service_report(
    capture: dict,
    job: dict,
    asset: dict,
    technician: dict,
    company: dict,
) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=15*mm, rightMargin=15*mm,
        topMargin=15*mm, bottomMargin=15*mm,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("title", fontSize=13, fontName="Helvetica-Bold", alignment=1)
    sub_style = ParagraphStyle("sub", fontSize=9, fontName="Helvetica", alignment=1)
    section_style = ParagraphStyle("section", fontSize=10, fontName="Helvetica-Bold",
                                    backColor=colors.HexColor("#1a3a5c"), textColor=colors.white,
                                    spaceAfter=2, spaceBefore=6)
    body_style = styles["Normal"]
    body_style.fontSize = 9

    sd = capture.get("structured_data") or {}
    deficiencies = sd.get("deficiencies") or []
    parts = sd.get("parts_replaced") or []

    story = []

    # Header
    story.append(Paragraph("ELEVATOR MAINTENANCE SERVICE REPORT", title_style))
    story.append(Paragraph(
        f"IS 14665 | Maharashtra Lifts Act 2017 | Form No: UC-LM-01 (Digital)", sub_style
    ))
    story.append(Spacer(1, 4*mm))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#1a3a5c")))
    story.append(Spacer(1, 3*mm))

    # Asset + Technician info table
    info_data = [
        ["Company / AMC", company.get("name", "—"), "Technician", technician.get("name", "—")],
        ["Asset / Lift Name", asset.get("name", "—"), "License No.", technician.get("license_number", "—")],
        ["Registration No.", asset.get("registration_number", "—"), "Date", job.get("scheduled_date", "—")],
        ["Location", asset.get("location", "—"), "Visit Type", job.get("visit_type", "—").replace("_", " ").title()],
        ["Floor Count", str(asset.get("floor_count", "—")), "Capacity", f"{asset.get('capacity_kg', '—')} kg"],
        ["Language", capture.get("language_detected", "en").upper(), "Confidence", f"{(capture.get('confidence_score') or 0):.0%}"],
    ]
    info_table = Table(info_data, colWidths=[42*mm, 55*mm, 38*mm, 45*mm])
    info_table.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 8),
        ("FONTNAME", (0,0), (0,-1), "Helvetica-Bold"),
        ("FONTNAME", (2,0), (2,-1), "Helvetica-Bold"),
        ("BACKGROUND", (0,0), (0,-1), colors.HexColor("#f0f4f8")),
        ("BACKGROUND", (2,0), (2,-1), colors.HexColor("#f0f4f8")),
        ("GRID", (0,0), (-1,-1), 0.5, colors.grey),
        ("VALIGN", (0,0), (-1,-1), "MIDDLE"),
        ("ROWBACKGROUND", (0,0), (-1,-1), [colors.white, colors.HexColor("#f9fbfc")]),
    ]))
    story.append(info_table)
    story.append(Spacer(1, 4*mm))

    # Inspection sections
    sections = [
        ("A. Machine Room", [
            ("Motor Condition", _val(sd, "machine_room", "motor_condition")),
            ("Oil Level", _val(sd, "machine_room", "oil_level")),
            ("Brake Lining Wear %", _val(sd, "machine_room", "brake_lining_wear_pct")),
            ("Controller Status", _val(sd, "machine_room", "controller_status")),
            ("Lubrication Performed", ", ".join(sd.get("machine_room", {}).get("lubrication_performed", []) or []) or "—"),
            ("Fault Codes", ", ".join(sd.get("machine_room", {}).get("fault_codes", []) or []) or "None"),
            ("Observations", _val(sd, "machine_room", "observations")),
        ]),
        ("B. Car / Cabin", [
            ("All Buttons Functional", _val(sd, "car_cab", "all_buttons_functional")),
            ("Floor Leveling", _val(sd, "car_cab", "floor_leveling")),
            ("Door Operation", _val(sd, "car_cab", "door_operation")),
            ("Emergency Comms Tested", _val(sd, "car_cab", "emergency_comms_tested")),
            ("Emergency Lighting Tested", _val(sd, "car_cab", "emergency_lighting_tested")),
        ]),
        ("C. Pit", [
            ("Water Present", _val(sd, "pit", "water_present")),
            ("Sump Pump Operational", _val(sd, "pit", "sump_pump_operational")),
            ("Buffer Condition", _val(sd, "pit", "buffer_condition")),
            ("Cleanliness", _val(sd, "pit", "cleanliness")),
        ]),
        ("D. Ropes & Suspension", [
            ("Broken Wires Found", _val(sd, "ropes", "broken_wires_found")),
            ("Tension Equalized", _val(sd, "ropes", "tension_equalized")),
            ("Lubrication Applied", _val(sd, "ropes", "lubrication_applied")),
            ("Condition", _val(sd, "ropes", "condition")),
        ]),
        ("E. Safety Systems", [
            ("Overspeed Governor", _val(sd, "safety_systems", "overspeed_governor")),
            ("ARD Tested", _val(sd, "safety_systems", "ARD_tested")),
            ("Door Safety Edges", _val(sd, "safety_systems", "door_safety_edges")),
            ("Interlock Check", _val(sd, "safety_systems", "interlock_check")),
        ]),
    ]

    for section_title, rows in sections:
        story.append(Paragraph(section_title, section_style))
        t = Table([[r[0], r[1]] for r in rows], colWidths=[80*mm, 100*mm])
        t.setStyle(TableStyle([
            ("FONTSIZE", (0,0), (-1,-1), 8),
            ("FONTNAME", (0,0), (0,-1), "Helvetica-Bold"),
            ("GRID", (0,0), (-1,-1), 0.5, colors.lightgrey),
            ("ROWBACKGROUND", (0,0), (-1,-1), [colors.white, colors.HexColor("#f9fbfc")]),
        ]))
        story.append(t)

    # Parts replaced
    story.append(Spacer(1, 2*mm))
    story.append(Paragraph("F. Parts Replaced", section_style))
    if parts:
        parts_data = [["Part Name", "Quantity", "Reason"]] + [
            [p.get("name","—"), str(p.get("quantity","—")), p.get("reason","—")]
            for p in parts
        ]
        pt = Table(parts_data, colWidths=[70*mm, 30*mm, 80*mm])
        pt.setStyle(TableStyle([
            ("FONTSIZE", (0,0), (-1,-1), 8),
            ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
            ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#1a3a5c")),
            ("TEXTCOLOR", (0,0), (-1,0), colors.white),
            ("GRID", (0,0), (-1,-1), 0.5, colors.lightgrey),
        ]))
        story.append(pt)
    else:
        story.append(Paragraph("No parts replaced this visit.", body_style))

    # Deficiencies
    story.append(Spacer(1, 2*mm))
    story.append(Paragraph("G. Deficiencies / Observations", section_style))
    sev_colors = {"critical": "#cc0000", "high": "#e65c00", "medium": "#e6a817", "low": "#2e7d32"}
    if deficiencies:
        def_data = [["Zone", "Item", "Severity", "Action Required", "Follow-up"]] + [
            [
                d.get("zone","—"), d.get("item","—"),
                d.get("severity","—").upper(),
                d.get("action_required","—"),
                "Yes" if d.get("follow_up_required") else "No",
            ]
            for d in deficiencies
        ]
        dt = Table(def_data, colWidths=[28*mm, 40*mm, 20*mm, 65*mm, 17*mm])
        dt.setStyle(TableStyle([
            ("FONTSIZE", (0,0), (-1,-1), 8),
            ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
            ("BACKGROUND", (0,0), (-1,0), colors.HexColor("#7b1313")),
            ("TEXTCOLOR", (0,0), (-1,0), colors.white),
            ("GRID", (0,0), (-1,-1), 0.5, colors.lightgrey),
        ]))
        story.append(dt)
    else:
        story.append(Paragraph("No deficiencies observed.", body_style))

    # Lift status + transcript
    story.append(Spacer(1, 3*mm))
    status = sd.get("lift_status_at_end", "—")
    status_color = "#2e7d32" if status == "operational" else "#cc0000"
    story.append(Paragraph(
        f'Lift Status at End of Visit: <font color="{status_color}"><b>{status.replace("_"," ").upper()}</b></font>',
        styles["Normal"]
    ))

    story.append(Spacer(1, 3*mm))
    story.append(Paragraph("H. Voice Transcript (Auto-captured)", section_style))
    transcript = capture.get("raw_transcript") or "Not available"
    story.append(Paragraph(transcript[:1000] + ("..." if len(transcript) > 1000 else ""), body_style))

    # Signatures
    story.append(Spacer(1, 6*mm))
    sig_data = [["Technician Signature", "Building Representative", "Office Use Only"]]
    sig_table = Table(sig_data, colWidths=[60*mm, 60*mm, 60*mm])
    sig_table.setStyle(TableStyle([
        ("FONTSIZE", (0,0), (-1,-1), 8),
        ("FONTNAME", (0,0), (-1,0), "Helvetica-Bold"),
        ("BOX", (0,0), (0,0), 0.5, colors.grey),
        ("BOX", (1,0), (1,0), 0.5, colors.grey),
        ("BOX", (2,0), (2,0), 0.5, colors.grey),
        ("MINROWHEIGHT", (0,0), (-1,-1), 18*mm),
        ("VALIGN", (0,0), (-1,-1), "TOP"),
    ]))
    story.append(sig_table)

    story.append(Spacer(1, 2*mm))
    generated_at = datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")
    story.append(Paragraph(
        f"<font size='7' color='grey'>Generated by Sayso AI · {generated_at} · "
        f"Capture ID: {capture.get('id','—')}</font>",
        styles["Normal"]
    ))

    doc.build(story)
    buf.seek(0)
    return buf.read()
