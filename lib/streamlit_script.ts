export const STREAMLIT_SCRIPT_CONTENT = `"""
Kurv Statement Analyzer & Optimization Engine
============================================
Local companion app for merchant statement audits and dual-track proposal generation.

To run:
  pip install streamlit pdfplumber pandas
  streamlit run kurv_statement_analyzer.py

Manual mode works fully offline. AI parsing requires a provider API key and internet access.
"""

import streamlit as st
import pandas as pd
import pdfplumber
import json
import os

# Optional AI — only needed for AI Assist mode
try:
    from google import genai
    from google.genai import types
    HAS_GENAI = True
except ImportError:
    HAS_GENAI = False

st.set_page_config(
    page_title="Kurv Statement Analyzer & Optimization Engine",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="expanded"
)

COMPLIANCE_DISCLAIMER = (
    "Surcharging availability depends on card brand rules, state law, merchant category, "
    "processor configuration, checkout disclosure, and receipt disclosure. Debit and prepaid "
    "cards must not be surcharged. This tool provides an estimate and is not legal or "
    "compliance advice."
)

PRIVACY_NOTICE = (
    "Automated AI parsing sends statement data to the selected AI provider for extraction. "
    "Use Manual Entry or Local Extraction for sensitive or restricted statements."
)

# Custom Styling to match the Kurv High-Contrast Premium theme
st.markdown("""
<style>
    .main-header {
        font-size: 2.5rem;
        font-weight: 700;
        color: #111827;
        margin-bottom: 0.5rem;
    }
    .sub-header {
        font-size: 1.1rem;
        color: #4B5563;
        margin-bottom: 2rem;
    }
    .metric-container {
        background-color: #F9FAFB;
        border: 1px solid #E5E7EB;
        padding: 1.5rem;
        border-radius: 0.5rem;
        box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
    }
    .savings-card {
        background-color: #ECFDF5;
        border: 1px solid #10B981;
        padding: 1.5rem;
        border-radius: 0.5rem;
        color: #065F46;
    }
    .highlight-val {
        font-size: 1.8rem;
        font-weight: 700;
    }
    .proposal-header {
        font-size: 1.5rem;
        font-weight: 600;
        margin-top: 1rem;
        margin-bottom: 1rem;
        color: #111827;
        border-bottom: 2px solid #E5E7EB;
        padding-bottom: 0.5rem;
    }
</style>
""", unsafe_allow_html=True)

# ----------------------------------------
# SIDEBAR CONFIGURATION (Kurv Buy Rates & Settings)
# ----------------------------------------
st.sidebar.title("Kurv Configuration")

st.sidebar.markdown("### Parser Mode")
parser_mode = st.sidebar.radio(
    "Select parsing mode",
    ["Manual Entry", "Local PDF Extraction", "AI Assist"],
    help="Manual Entry requires no API key. AI Assist sends data to a provider."
)

st.sidebar.markdown("### API Authentication (AI Assist only)")
gemini_key = st.sidebar.text_input(
    "Gemini API Key",
    value=os.getenv("GEMINI_API_KEY", ""),
    type="password",
    help="Required only for AI Assist mode. Manual Entry and Local Extraction work without a key."
)

st.sidebar.markdown("### 📈 Kurv Schedule A Buy Rates")

# Visa/MC/Disc Buy Rates
st.sidebar.subheader("Visa / MC / Discover Standard")
vmd_basis = st.sidebar.slider("Basis Points Markup (%)", 0.0, 1.0, 0.05, 0.01, help="Default is 0.05% (5 bps)")
vmd_per_tx = st.sidebar.number_input("Per Transaction Fee ($)", value=0.05, step=0.01, format="%.2f")

# Amex OptBlue Buy Rates
st.sidebar.subheader("American Express OptBlue")
amex_basis = st.sidebar.slider("Amex Basis Points (%)", 0.0, 2.0, 0.15, 0.01, help="Default is 0.15% (15 bps)")
amex_per_tx = st.sidebar.number_input("Amex Per Tx Fee ($)", value=0.10, step=0.01, format="%.2f")

# Kurv Zero-Fee Surcharging Parameters
st.sidebar.subheader("Zero-Fee Surcharge Program")
surcharge_pct = st.sidebar.slider("Consumer Surcharge Rate (%)", 3.0, 4.0, 3.5, 0.1)
monthly_gateway = st.sidebar.number_input("Monthly SaaS/Gateway Fee ($)", value=49.00, step=5.00, format="%.2f")
zero_per_tx = st.sidebar.number_input("Zero-Fee Network Fee Per Tx ($)", value=0.10, step=0.01, format="%.2f")

# Estimations for missing values
st.sidebar.subheader("Estimation Rules")
est_interchange_pct = st.sidebar.slider("Est. Interchange Rate (%)", 1.0, 3.0, 1.9, 0.1, help="Used if interchange cost is not explicitly detailed in the statement.")
est_visa_split = st.sidebar.slider("Est. Visa/MC/Disc Volume Split (%)", 50, 100, 85, 5, help="Assumed proportion of volume for standard card brands.")

# ----------------------------------------
# APPLICATION BODY
# ----------------------------------------
st.markdown('<div class="main-header">Kurv Statement Analyzer & Optimization Engine</div>', unsafe_allow_html=True)
st.markdown('<div class="sub-header">Merchant statement audit, processing cost analysis, and proposal generation</div>', unsafe_allow_html=True)

tab_manual, tab_upload, tab_about = st.tabs(["Manual Entry", "PDF Upload", "About"])

parsed_data = None

def parse_pdf_with_gemini(pdf_path, api_key):
    if not HAS_GENAI:
        st.error("google-genai package not installed. Run: pip install google-genai")
        return None
    try:
        client = genai.Client(api_key=api_key)
        with open(pdf_path, "rb") as f:
            pdf_bytes = f.read()
        response = client.models.generate_content(
            model='gemini-2.0-flash',
            contents=[
                types.Part.from_bytes(data=pdf_bytes, mime_type="application/pdf"),
                "Extract merchant statement data as JSON with keys: merchantName, statementPeriod, grossVolume, totalFees, transactionCount, interchangeFees, processorMarkup, visaMcDiscoverVolume, visaMcDiscoverTx, amexVolume, amexTx, analysisSummary."
            ],
            config=types.GenerateContentConfig(response_mime_type="application/json")
        )
        return json.loads(response.text.strip())
    except Exception as e:
        st.error(f"AI parsing failed: {e}. Use Manual Entry or Local Extraction.")
        return None

def extract_local_pdf_text(pdf_file):
    try:
        text = ""
        with pdfplumber.open(pdf_file) as pdf:
            for page in pdf.pages:
                text_content = page.extract_text()
                if text_content:
                    text += text_content + "\\n"
        return text
    except Exception as e:
        st.warning(f"Local text extraction failed: {e}")
        return ""

DEMO_DATA = {
    "merchantName": "Apex Retail Group",
    "statementPeriod": "June 2026",
    "grossVolume": 125000.00,
    "totalFees": 3850.00,
    "transactionCount": 1520,
    "interchangeFees": 2375.00,
    "processorMarkup": 1475.00,
    "visaMcDiscoverVolume": 106250.00,
    "visaMcDiscoverTx": 1292,
    "amexVolume": 18750.00,
    "amexTx": 228,
    "analysisSummary": "Demo data for illustration only."
}

def get_defaults():
    d = {"merchantName": "", "statementPeriod": "", "grossVolume": 0.0, "totalFees": 0.0,
         "transactionCount": 1, "interchangeFees": 0.0, "processorMarkup": 0.0,
         "visaMcDiscoverVolume": 0.0, "visaMcDiscoverTx": 0, "amexVolume": 0.0, "amexTx": 0,
         "analysisSummary": ""}
    if "parsed_data" in st.session_state:
        p = st.session_state["parsed_data"]
        for k in d:
            if k in p and p[k] is not None:
                d[k] = p[k]
    return d

with tab_upload:
    st.write("Upload a PDF for local text extraction or optional AI Assist parsing.")
    st.info(PRIVACY_NOTICE)
    uploaded_file = st.file_uploader("Statement PDF", type=["pdf"], key="upload_uploader")
    if uploaded_file is not None:
        st.write(f"**File:** {uploaded_file.name}")
        with st.spinner("Extracting text locally..."):
            extracted_text = extract_local_pdf_text(uploaded_file)
        if extracted_text:
            st.success(f"Extracted {len(extracted_text)} characters locally.")
            with st.expander("Preview extracted text"):
                st.text(extracted_text[:2000])
        else:
            st.warning("No text extracted. PDF may be scanned — use Manual Entry or AI Assist.")
        if parser_mode == "AI Assist":
            ai_consent = st.checkbox("I authorize sending this statement to the AI provider")
            if gemini_key and ai_consent:
                if st.button("Parse with Gemini AI"):
                    temp_path = "temp_statement.pdf"
                    with open(temp_path, "wb") as f:
                        f.write(uploaded_file.getbuffer())
                    parsed = parse_pdf_with_gemini(temp_path, gemini_key)
                    if os.path.exists(temp_path):
                        os.remove(temp_path)
                    if parsed:
                        st.session_state["parsed_data"] = parsed
                        st.success("AI parsing complete — switch to Manual Entry to review values.")
            elif not gemini_key:
                st.warning("Enter a Gemini API key in the sidebar for AI Assist.")

with tab_manual:
    st.write("Enter statement values directly. No API key required.")
    if st.button("Load Demo Data"):
        st.session_state["parsed_data"] = DEMO_DATA
        st.rerun()
    d = get_defaults()
    with st.form("manual_entry_form"):
        col_m1, col_m2 = st.columns(2)
        with col_m1:
            merchant_name = st.text_input("Merchant Name", value=d["merchantName"])
            statement_period = st.text_input("Statement Period", value=d["statementPeriod"])
            gross_volume = st.number_input("Gross Volume ($)", value=float(d["grossVolume"]), min_value=0.0, step=100.0)
            total_fees = st.number_input("Total Fees ($)", value=float(d["totalFees"]), min_value=0.0, step=10.0)
            transaction_count = st.number_input("Transaction Count", value=int(d["transactionCount"]), min_value=1, step=1)
        with col_m2:
            visa_vol = st.number_input("Visa/MC/Disc Volume ($)", value=float(d["visaMcDiscoverVolume"]), min_value=0.0)
            visa_tx = st.number_input("Visa/MC/Disc Transactions", value=int(d["visaMcDiscoverTx"]), min_value=0)
            amex_vol = st.number_input("Amex Volume ($)", value=float(d["amexVolume"]), min_value=0.0)
            amex_tx = st.number_input("Amex Transactions", value=int(d["amexTx"]), min_value=0)
            ic_fees_input = st.number_input("Interchange ($, 0=estimate)", value=float(d["interchangeFees"]), min_value=0.0)
            proc_markup_input = st.number_input("Processor Markup ($, 0=derive)", value=float(d["processorMarkup"]), min_value=0.0)
        summary_text = st.text_area("Audit Observations", value=d["analysisSummary"], height=100)
        if st.form_submit_button("Build Proposal"):
            resolved_ic = ic_fees_input if ic_fees_input > 0 else (gross_volume * (est_interchange_pct / 100))
            resolved_markup = proc_markup_input if proc_markup_input > 0 else max(0, total_fees - resolved_ic)
            st.session_state["active_audit"] = {
                "merchantName": merchant_name, "statementPeriod": statement_period,
                "grossVolume": gross_volume, "totalFees": total_fees, "transactionCount": transaction_count,
                "interchangeFees": resolved_ic, "processorMarkup": resolved_markup,
                "visaMcDiscoverVolume": visa_vol if visa_vol > 0 else gross_volume * (est_visa_split / 100),
                "visaMcDiscoverTx": visa_tx if visa_tx > 0 else int(transaction_count * (est_visa_split / 100)),
                "amexVolume": amex_vol if amex_vol > 0 else gross_volume * (1 - est_visa_split / 100),
                "amexTx": amex_tx if amex_tx > 0 else int(transaction_count * (1 - est_visa_split / 100)),
                "analysisSummary": summary_text
            }
            st.success("Proposal ready — scroll down to view results.")

with tab_about:
    st.subheader("Kurv Statement Analyzer")
    st.markdown("""
    Internal merchant services audit tool for Interchange-Plus and surcharge model estimates.
    - **Manual Entry** works fully offline
    - **Local Extraction** uses pdfplumber (no AI)
    - **AI Assist** requires API key and internet — not fully offline
    """)
    st.warning(COMPLIANCE_DISCLAIMER)

if "active_audit" not in st.session_state:
    st.info("Enter statement data in Manual Entry to begin an audit, or load demo data.")
    st.stop()

aud = st.session_state["active_audit"]
if aud["grossVolume"] <= 0:
    st.info("Enter statement data in Manual Entry to begin an audit.")
    st.stop()

st.write("---")
st.markdown("### 📊 Active Audit: " + aud['merchantName'] + " (" + aud['statementPeriod'] + ")")

# Summary cards
curr_eff_rate = (aud["totalFees"] / aud["grossVolume"]) * 100 if aud["grossVolume"] > 0 else 0.0
avg_ticket = aud["grossVolume"] / aud["transactionCount"] if aud["transactionCount"] > 0 else 0.0

col_c1, col_c2, col_c3, col_c4 = st.columns(4)
with col_c1:
    st.markdown("""
    <div class="metric-container">
        <div style="font-size:0.9rem; color:#6B7280;">Gross Processing Volume</div>
        <div class="highlight-val">""" + "$" + "{:,.2f}".format(aud['grossVolume']) + """</div>
        <div style="font-size:0.8rem; color:#6B7280;">Transacted Amount</div>
    </div>
    """, unsafe_allow_html=True)
with col_c2:
    st.markdown("""
    <div class="metric-container">
        <div style="font-size:0.9rem; color:#6B7280;">Current Total Fees</div>
        <div class="highlight-val" style="color:#DC2626;">""" + "$" + "{:,.2f}".format(aud['totalFees']) + """</div>
        <div style="font-size:0.8rem; color:#6B7280;">Total Processor Bill</div>
    </div>
    """, unsafe_allow_html=True)
with col_c3:
    st.markdown("""
    <div class="metric-container">
        <div style="font-size:0.9rem; color:#6B7280;">Effective Processing Rate</div>
        <div class="highlight-val">""" + "{:.2f}%".format(curr_eff_rate) + """</div>
        <div style="font-size:0.8rem; color:#6B7280;">Average Ticket: """ + "$" + "{:.2f}".format(avg_ticket) + """</div>
    </div>
    """, unsafe_allow_html=True)
with col_c4:
    st.markdown("""
    <div class="metric-container">
        <div style="font-size:0.9rem; color:#6B7280;">Total Transaction Count</div>
        <div class="highlight-val">""" + "{:,}".format(aud['transactionCount']) + """</div>
        <div style="font-size:0.8rem; color:#6B7280;">Settled Card Sales</div>
    </div>
    """, unsafe_allow_html=True)

# ----------------------------------------
# MATH ENGINE CALCULATIONS
# ----------------------------------------
# 1. Base Interchange Cost
ic_cost = aud["interchangeFees"] if aud["interchangeFees"] else (aud["grossVolume"] * (est_interchange_pct / 100))
curr_markup = aud["totalFees"] - ic_cost

# 2. Kurv Standard Interchange-Plus Optimization
# Formula: Interchange + Buy Rate Markup
# VMD markup: (VMD Vol * basis) + (VMD Tx * per_tx)
# Amex markup: (Amex Vol * basis) + (Amex Tx * per_tx)
vmd_markup_val = (aud["visaMcDiscoverVolume"] * (vmd_basis / 100)) + (aud["visaMcDiscoverTx"] * vmd_per_tx)
amex_markup_val = (aud["amexVolume"] * (amex_basis / 100)) + (aud["amexTx"] * amex_per_tx)
kurv_std_markup = vmd_markup_val + amex_markup_val
kurv_std_total_fees = ic_cost + kurv_std_markup
std_monthly_savings = aud["totalFees"] - kurv_std_total_fees
std_annualized_savings = std_monthly_savings * 12

# 3. Kurv Zero-Fee Surcharging Program (Margin Shift)
# Merchant cost: (Tx Count * Zero-Per-Tx) + Gateway Monthly
kurv_zf_merchant_cost = (aud["transactionCount"] * zero_per_tx) + monthly_gateway
zf_monthly_savings = aud["totalFees"] - kurv_zf_merchant_cost
zf_annualized_savings = zf_monthly_savings * 12

# ----------------------------------------
# SIDE-BY-SIDE PROPOSAL LAYOUT
# ----------------------------------------
st.write(" ")
st.markdown('<div class="proposal-header">Merchant Acquisition Optimization Tracks</div>', unsafe_allow_html=True)

col_t1, col_t2 = st.columns(2)

with col_t1:
    st.subheader("💡 Track A: Kurv Standard Interchange-Plus")
    st.write("Ideal for corporate clients and premium brands wanting standard card payments optimized to absolute wholesale cost indices.")
    
    st.markdown("""
    <div class="metric-container" style="border-left: 5px solid #3B82F6;">
        <p><b>Proposed Kurv Fee:</b> """ + "$" + "{:,.2f}".format(kurv_std_total_fees) + """ / mo</p>
        <p><b>Estimated True Interchange:</b> """ + "$" + "{:,.2f}".format(ic_cost) + """</p>
        <p><b>Kurv Platform Markup:</b> """ + "$" + "{:,.2f}".format(kurv_std_markup) + " (Visa/MC @ " + "{:.2f}%".format(vmd_basis) + " + " + "$" + "{:.2f}".format(vmd_per_tx) + ", Amex @ " + "{:.2f}%".format(amex_basis) + " + " + "$" + "{:.2f}".format(amex_per_tx) + """)</p>
        <div class="savings-card" style="background-color: #EFF6FF; border-color: #3B82F6; color: #1E40AF; margin-top: 1rem;">
            <b>💰 Monthly Savings: """ + "$" + "{:,.2f}".format(std_monthly_savings) + """</b><br>
            <b>📅 Annualized Savings: """ + "$" + "{:,.2f}".format(std_annualized_savings) + """</b><br>
            <b>📉 Proposed Effective Rate: """ + "{:.2f}%".format((kurv_std_total_fees / aud["grossVolume"] * 100) if aud["grossVolume"] > 0 else 0.0) + """</b>
        </div>
    </div>
    """, unsafe_allow_html=True)

with col_t2:
    st.subheader("Track B: Zero-Fee / Surcharge Model Estimate")
    st.write("Surcharge-ready estimate subject to compliance review. Merchant pays gateway SaaS + per-tx network fees.")
    
    st.markdown("""
    <div class="metric-container" style="border-left: 5px solid #10B981;">
        <p><b>Proposed Merchant Cost:</b> """ + "$" + "{:,.2f}".format(kurv_zf_merchant_cost) + """ / mo</p>
        <p><b>Fixed SaaS Platform Gateway Fee:</b> """ + "$" + "{:,.2f}".format(monthly_gateway) + """</p>
        <p><b>Flat Network Fee:</b> """ + "$" + "{:,.2f}".format(aud['transactionCount'] * zero_per_tx) + " (" + "{:,}".format(aud['transactionCount']) + " transactions @ " + "$" + "{:.2f}".format(zero_per_tx) + """)</p>
        <div class="savings-card" style="margin-top: 1rem;">
            <b>💰 Monthly Savings: """ + "$" + "{:,.2f}".format(zf_monthly_savings) + """</b><br>
            <b>📅 Annualized Savings: """ + "$" + "{:,.2f}".format(zf_annualized_savings) + """</b><br>
            <b>📉 Proposed Effective Rate: """ + "{:.2f}%".format((kurv_zf_merchant_cost / aud["grossVolume"] * 100) if aud["grossVolume"] > 0 else 0.0) + """</b>
        </div>
    </div>
    """, unsafe_allow_html=True)

# Summary table contrasting
st.write(" ")
st.markdown("### Cost Breakdown & Comparison Matrix")

comparison_df = pd.DataFrame({
    "Financial Metric": [
        "Processing Volume",
        "Estimated Interchange (Wholesale)",
        "Processor Markup / SaaS Fee",
        "Total Monthly Merchant Cost",
        "Effective Processing Rate (%)",
        "Net Monthly Savings",
        "Annualized Optimization Savings"
    ],
    "Current Processor": [
        "$" + "{:,.2f}".format(aud['grossVolume']),
        "$" + "{:,.2f}".format(ic_cost),
        "$" + "{:,.2f}".format(curr_markup),
        "$" + "{:,.2f}".format(aud['totalFees']),
        "{:.2f}%".format(curr_eff_rate),
        "$0.00",
        "$0.00"
    ],
    "Track A: Kurv Standard": [
        "$" + "{:,.2f}".format(aud['grossVolume']),
        "$" + "{:,.2f}".format(ic_cost),
        "$" + "{:,.2f}".format(kurv_std_markup),
        "$" + "{:,.2f}".format(kurv_std_total_fees),
        "{:.2f}%".format((kurv_std_total_fees / aud['grossVolume'] * 100) if aud['grossVolume'] > 0 else 0.0),
        "$" + "{:,.2f}".format(std_monthly_savings),
        "$" + "{:,.2f}".format(std_annualized_savings)
    ],
    "Track B: Kurv Zero-Fee": [
        "$" + "{:,.2f}".format(aud['grossVolume']),
        "$0.00 (Customer Paid)",
        "$" + "{:,.2f}".format(monthly_gateway) + " (SaaS) + " + "{:.0f}¢/tx".format(zero_per_tx*100),
        "$" + "{:,.2f}".format(kurv_zf_merchant_cost),
        "{:.2f}%".format((kurv_zf_merchant_cost / aud['grossVolume'] * 100) if aud['grossVolume'] > 0 else 0.0),
        "$" + "{:,.2f}".format(zf_monthly_savings),
        "$" + "{:,.2f}".format(zf_annualized_savings)
    ]
})

st.dataframe(comparison_df, use_container_width=True, hide_index=True)

# ----------------------------------------
# EXPORTS & REPORTS
# ----------------------------------------
st.write(" ")
st.markdown("### Export Optimization Proposal")

html_report = """
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: Arial, sans-serif; margin: 30px; color: #111827; }
        .header { border-bottom: 2px solid #111827; padding-bottom: 15px; margin-bottom: 30px; }
        .merchant-title { font-size: 24px; font-weight: bold; }
        .section-title { font-size: 18px; font-weight: bold; margin-top: 30px; color: #1E3A8A; }
        .metric-table { width: 100%; border-collapse: collapse; margin-top: 15px; }
        .metric-table th, .metric-table td { border: 1px solid #E5E7EB; padding: 12px; text-align: left; }
        .metric-table th { background-color: #F3F4F6; font-weight: bold; }
        .savings { color: #059669; font-weight: bold; }
    </style>
</head>
<body>
    <div class="header">
        <div class="merchant-title">KURV COST OPTIMIZATION ANALYSIS PROPOSAL</div>
        <div>Prepared for: <b>""" + aud['merchantName'] + """</b> | Audit Period: <b>""" + aud['statementPeriod'] + """</b></div>
    </div>
    
    <div class="section-title">Current Processing Cost Footprint</div>
    <table class="metric-table">
        <tr><th>Metric</th><th>Amount</th></tr>
        <tr><td>Gross processing volume</td><td>""" + "$" + "{:,.2f}".format(aud['grossVolume']) + """</td></tr>
        <tr><td>Total credit card transaction count</td><td>""" + "{:,}".format(aud['transactionCount']) + """</td></tr>
        <tr><td>Total card fees charged</td><td>""" + "$" + "{:,.2f}".format(aud['totalFees']) + """</td></tr>
        <tr><td>Current effective processing rate</td><td>""" + "{:.2f}%".format(curr_eff_rate) + """</td></tr>
    </table>

    <div class="section-title">Optimized Merchant Proposals</div>
    <table class="metric-table">
        <thead>
            <tr>
                <th>Optimization Option</th>
                <th>Estimated Monthly Fees</th>
                <th>Net Monthly Savings</th>
                <th>Annualized Savings</th>
                <th>New Effective Rate</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td><b>Track A: Standard Interchange-Plus</b></td>
                <td>""" + "$" + "{:,.2f}".format(kurv_std_total_fees) + """</td>
                <td class="savings">""" + "$" + "{:,.2f}".format(std_monthly_savings) + """</td>
                <td class="savings">""" + "$" + "{:,.2f}".format(std_annualized_savings) + """</td>
                <td>""" + "{:.2f}%".format((kurv_std_total_fees / aud['grossVolume'] * 100) if aud['grossVolume'] > 0 else 0.0) + """</td>
            </tr>
            <tr>
                <td><b>Track B: Zero-Fee Surcharging</b></td>
                <td>""" + "$" + "{:,.2f}".format(kurv_zf_merchant_cost) + """</td>
                <td class="savings">""" + "$" + "{:,.2f}".format(zf_monthly_savings) + """</td>
                <td class="savings">""" + "$" + "{:,.2f}".format(zf_annualized_savings) + """</td>
                <td>""" + "{:.2f}%".format((kurv_zf_merchant_cost / aud['grossVolume'] * 100) if aud['grossVolume'] > 0 else 0.0) + """</td>
            </tr>
        </tbody>
    </table>

    <div class="section-title">Compliance Disclaimer</div>
    <p style="font-size:12px;">""" + COMPLIANCE_DISCLAIMER + """</p>

    <div style="margin-top: 50px; font-size: 11px; color: #6B7280; text-align: center; border-top: 1px solid #E5E7EB; padding-top: 15px;">
        Kurv Statement Analyzer &amp; Optimization Engine | Estimated savings — not guaranteed
    </div>
</body>
</html>
"""

st.download_button(
    "📥 Export Styled HTML Client Proposal",
    data=html_report,
    file_name=f"Kurv_Proposal_" + aud['merchantName'].replace(' ', '_') + ".html",
    mime="text/html",
    use_container_width=True
)
`;
