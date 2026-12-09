"""
Pure-Python PDF (%PDF-1.4), Excel SpreadsheetML (.xls), and CSV export generators.
Zero third-party PDF dependencies required.
"""
import csv
import io
from html import escape
from typing import Any, List


def _pdf_escape(text: str) -> str:
    safe = "".join(ch if 32 <= ord(ch) <= 126 else " " for ch in str(text or ""))
    return safe.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_simple_pdf(lines: List[str], title: str = "NexusHRMS Document") -> bytes:
    """Build a valid multi-line A4 PDF-1.4 binary document using built-in Helvetica."""
    pages_lines: List[List[str]] = []
    chunk_size = 52
    for i in range(0, max(1, len(lines)), chunk_size):
        pages_lines.append(lines[i:i + chunk_size])

    objects: List[bytes] = []

    # 1: Catalog, 2: Pages (placeholder), 3: Regular Font, 4: Bold Font
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    objects.append(b"")  # placeholder for 2 0 obj
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")
    objects.append(b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n")

    page_ids = []
    next_id = 5
    for p_lines in pages_lines:
        content_ops = ["BT", "/F2 11 Tf", "40 800 Td", f"({_pdf_escape(title)}) Tj", "/F1 9.5 Tf", "0 -22 Td"]
        for idx, line in enumerate(p_lines):
            if idx > 0:
                content_ops.append("0 -14 Td")
            content_ops.append(f"({_pdf_escape(line)}) Tj")
        content_ops.append("ET")
        stream_bytes = "\n".join(content_ops).encode("latin-1", errors="replace")

        content_id = next_id
        page_id = next_id + 1
        next_id += 2
        page_ids.append(page_id)

        objects.append(
            f"{content_id} 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream\nendobj\n"
        )
        objects.append(
            f"{page_id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents {content_id} 0 R >>\nendobj\n".encode("ascii")
        )

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[1] = f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>\nendobj\n".encode("ascii")

    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)

    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    out.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)


def generate_payslip_pdf(payslip: Any, lines: List[Any], company: Any) -> bytes:
    comp_name = getattr(company, "name", "NexusHRMS Enterprise") if company else "NexusHRMS Enterprise"
    reg_no = getattr(company, "registration_no", "") if company else ""
    det = {}
    try:
        import json
        det = json.loads(getattr(company, "statutory_config_json", "{}") or "{}").get("company_details", {})
    except Exception:
        det = {}

    address_parts = [det.get("street", ""), det.get("city", ""), det.get("state", "")]
    address_str = ", ".join([p for p in address_parts if p]) or getattr(company, "country_name", "India")
    gstin = det.get("tax_id", "") or reg_no

    curr = getattr(payslip, "currency", "INR") or "INR"
    earnings = [l for l in lines if l.category == "earning"]
    deductions = [l for l in lines if l.category == "employee_deduction"]
    employers = [l for l in lines if l.category == "employer_contribution"]

    pdf_lines = [
        f"COMPANY: {comp_name}",
        f"Address: {address_str} | Tax ID / GSTIN: {gstin or 'N/A'}",
        "=" * 84,
        f"PAYSLIP NO: {payslip.payslip_number}        STATUS: {str(payslip.status).upper()}",
        f"Employee: {payslip.employee_name} ({payslip.employee_code})",
        f"Department: {payslip.department_name} | Designation: {payslip.designation}",
        f"Joining Date: {payslip.joining_date or '-'} | UAN: {payslip.uan_number or '-'} | PAN: {payslip.pan_number or '-'}",
        f"Bank Account (Masked): {payslip.masked_bank or '-'}",
        "-" * 84,
        (
            f"Attendance -> Calendar: {payslip.calendar_days} | Scheduled: {payslip.scheduled_days} | "
            f"Present: {payslip.present_days} | Paid Leave: {payslip.paid_leave_days} | "
            f"Unpaid: {payslip.unpaid_leave_days} | Payable: {payslip.payable_days} | OT Hrs: {payslip.overtime_hours}"
        ),
        "=" * 84,
        "EARNINGS:",
    ]
    for e in earnings:
        pdf_lines.append(f"  {e.component_name:<45} ({e.component_code:<12})  {curr} {float(e.prorated_amount):>10,.2f}")
    pdf_lines.append(f"  TOTAL GROSS EARNINGS: {curr} {float(payslip.gross_earnings):,.2f}")
    pdf_lines.append("-" * 84)
    pdf_lines.append("EMPLOYEE DEDUCTIONS:")
    if deductions:
        for d in deductions:
            pdf_lines.append(f"  {d.component_name:<45} ({d.component_code:<12})  {curr} {float(d.prorated_amount):>10,.2f}")
    else:
        pdf_lines.append("  None")
    pdf_lines.append(f"  TOTAL DEDUCTIONS: {curr} {float(payslip.total_deductions):,.2f}")
    pdf_lines.append("=" * 84)
    pdf_lines.append(f"NET PAYABLE: {curr} {float(payslip.net_payable):,.2f}")
    pdf_lines.append(f"Amount in Words: {payslip.amount_in_words}")
    pdf_lines.append("-" * 84)
    pdf_lines.append("EMPLOYER CONTRIBUTIONS (Informational - Not deducted from Net Pay):")
    if employers:
        for em in employers:
            pdf_lines.append(f"  {em.component_name:<45} ({em.component_code:<12})  {curr} {float(em.prorated_amount):>10,.2f}")
    else:
        pdf_lines.append("  None")
    pdf_lines.append("=" * 84)
    pdf_lines.append("Generated by NexusHRMS Payroll Rules Engine. Computer-generated statement.")

    return build_simple_pdf(pdf_lines, title=f"NexusHRMS Payslip - {payslip.payslip_number}")


def generate_report_pdf(title: str, headers: List[str], rows: List[List[Any]]) -> bytes:
    lines = [" | ".join(str(h) for h in headers), "-" * 84]
    for r in rows:
        lines.append(" | ".join(str(c) for c in r))
    if not rows:
        lines.append("No records matched the selected filter.")
    return build_simple_pdf(lines, title=f"NexusHRMS Report - {title}")


def generate_report_csv(headers: List[str], rows: List[List[Any]]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(headers)
    for r in rows:
        writer.writerow(r)
    return buf.getvalue()


def generate_report_xls(title: str, headers: List[str], rows: List[List[Any]]) -> bytes:
    xml_rows = ['<Row>' + ''.join(f'<Cell><Data ss:Type="String">{escape(str(h))}</Data></Cell>' for h in headers) + '</Row>']
    for r in rows:
        cells = []
        for c in r:
            if isinstance(c, (int, float)):
                cells.append(f'<Cell><Data ss:Type="Number">{c}</Data></Cell>')
            else:
                cells.append(f'<Cell><Data ss:Type="String">{escape(str(c))}</Data></Cell>')
        xml_rows.append('<Row>' + ''.join(cells) + '</Row>')
    xml = (
        '<?xml version="1.0"?>'
        '<?mso-application progid="Excel.Sheet"?>'
        '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" '
        'xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'
        f'<Worksheet ss:Name="{escape(title[:30])}"><Table>'
        + "".join(xml_rows)
        + '</Table></Worksheet></Workbook>'
    )
    return xml.encode("utf-8")
