import React, { createContext, useContext, useState } from 'react';

export type StaffLang = 'en' | 'te';

const LABELS = {
  en: {
    brandName: 'KAKATIYA AQUA NEEDS',
    brandSub: 'Staff Billing Portal',
    navDashboard: 'Dashboard',
    navCashBilling: 'Cash Billing',
    navCreditBilling: 'Credit Billing (Appu)',
    navSalesBills: 'Sales History',
    navStockInward: 'Stock Inward',
    navProducts: 'Products',
    navCultures: 'Culture Cycles',
    navCreditCollection: 'Credit Collection',
    navPayments: 'Payments',
    navFarmers: 'Farmer Register',
    navDayClose: 'Day Close',
    navHarvestDraft: 'Harvest Draft',
    navStatement: 'Statement',
    signOut: 'Sign Out',
    selectBillingTitle: 'Choose Billing Type',
    selectBillingSub: 'Separate workflows keep Cash counter speed fast and Credit (Appu) limits strictly protected.',
    cashCardTitle: 'Cash Billing',
    cashCardDesc: 'Fast billing for New Customers, Existing Customers/Farmers, or Walk-in Customers using Cash, UPI, or Bank Transfer. No credit approval or culture cycle needed.',
    openCashBilling: 'Open Cash Billing',
    creditCardTitle: 'Credit Billing (Appu)',
    creditCardDesc: 'Protected credit billing strictly for credit-approved active Shop Farmers with verified agreement, active culture cycle, and available credit limit.',
    openCreditBilling: 'Open Credit Billing',
    customerType: 'Customer Type',
    newCustomer: 'New Customer',
    existingCustomer: 'Existing Customer / Farmer',
    walkInCustomer: 'Walk-in Customer',
    customerName: 'Customer Name',
    mobileNumber: 'Mobile Number',
    addressVillage: 'Address / Village',
    whatsappNumber: 'WhatsApp Mobile (Optional)',
    whatsappOptInLabel: 'Customer opted in for WhatsApp invoice PDF & usage instructions',
    saveCustomerBtn: 'Save Customer & Select',
    searchFarmerPlaceholder: 'Search by name, mobile, or FRM code…',
    productsSection: 'Products & Quantities (FEFO)',
    searchProductPlaceholder: 'Search product by name, brand, or code…',
    paymentMethod: 'Payment Method',
    createCashBill: 'Complete Cash Sale',
    createCreditBill: 'Complete Credit Sale (Appu)',
    creatingBill: 'Creating Invoice…',
    creditLimit: 'Credit Limit',
    outstandingBalance: 'Outstanding Balance',
    availableCredit: 'Available Credit',
    agreementStatus: 'Agreement Status',
    cultureCycle: 'Active Culture Cycle',
    pondOptionalHint: 'Pond selection is not required',
    upfrontPaymentOptional: 'Optional Upfront Partial Payment',
    invoiceTitle: 'Invoice Generated',
    printInvoice: 'Print / PDF',
    downloadPdf: 'Download PDF',
    sendWhatsapp: 'Send WhatsApp',
    retryWhatsapp: 'Retry WhatsApp',
    manualWhatsappShare: 'Manual WhatsApp Share',
    copyShareText: 'Copy Message',
    salesHistoryTitle: 'Sales History',
    filterAll: 'All',
    filterCash: 'Cash',
    filterUpi: 'UPI',
    filterBank: 'Bank',
    filterCredit: 'Credit',
    filterMixed: 'Mixed',
    stockInwardTitle: 'Stock Inward (PO → Supplier Invoice Review)',
    stockInwardSub: 'Select Supplier → Pending PO → Brand → Category → Product. Submit multi-product / multi-batch supplier invoice for Admin GRN approval (sellable stock stays unchanged until Admin posts GRN).',
    stepSupplier: '1. Supplier *',
    stepPendingPo: '2. Pending Purchase Order *',
    stepBrand: '3. Company / Brand',
    stepCategory: '4. Product Category',
    stepProduct: '5. Product (Admin Master) *',
    invoiceHeaderTitle: 'Supplier Invoice Header (Entered Once)',
    addLineBtn: 'Add Product / Batch',
    updateLineBtn: 'Update Line',
    submitForReviewBtn: 'Submit Invoice for Admin Review',
    submittedQueueTitle: 'Submitted Invoices & PO Reconciliation Status',
    noStockUntilGrnNotice: 'Zero inventory increase on submission — sellable stock updates only after authorized Admin GRN posting.',
    printReceivingChecklist: 'Print PO Receiving Checklist',
    originalSubtotal: 'Original Subtotal',
    productDiscount: 'Product Discount',
    overallBillDiscount: 'Overall Bill Discount',
    totalDiscountSaved: 'Total Discount Saved',
    taxableAmount: 'Taxable Amount',
    gstAmount: 'GST Amount',
    grandTotal: 'Grand Total',
    discountReason: 'Discount Reason *',
    discountReasonPlaceholder: 'Reason required (e.g. loyal farmer / bulk order)',
    requestAdminApproval: 'Request Admin Approval',
    discModeNone: 'No Disc',
    discModePercent: 'Disc %',
    discModeAmount: 'Disc ₹',
    approvalPendingBadge: 'Approval Pending Admin Review',
    approvalApprovedBadge: 'Admin Approved — Ready to Complete Bill',
    taxInvoiceLabel: 'TAX INVOICE',
    billOfSupplyLabel: 'BILL OF SUPPLY',
    retailInvoiceLabel: 'RETAIL INVOICE',
  },
  te: {
    brandName: 'కాకతీయ ఆక్వా నీడ్స్',
    brandSub: 'స్టాఫ్ బిల్లింగ్ పోర్టల్',
    navDashboard: 'డాష్‌బోర్డ్',
    navCashBilling: 'నగదు బిల్లింగ్',
    navCreditBilling: 'అప్పు బిల్లింగ్ (క్రెడిట్)',
    navSalesBills: 'అమ్మకాల చరిత్ర',
    navStockInward: 'స్టాక్ ఇన్‌వర్డ్',
    navProducts: 'ఉత్పత్తులు',
    navCultures: 'కల్చర్ సైకిల్స్',
    navCreditCollection: 'అప్పు వసూలు',
    navPayments: 'చెల్లింపులు',
    navFarmers: 'రైతు నమోదు',
    navDayClose: 'డే క్లోజ్',
    navHarvestDraft: 'హార్వెస్ట్ డ్రాఫ్ట్',
    navStatement: 'స్టేట్‌మెంట్',
    signOut: 'లాగౌట్',
    selectBillingTitle: 'బిల్లింగ్ రకాన్ని ఎంచుకోండి',
    selectBillingSub: 'నగదు బిల్లింగ్ వేగంగా ఉంటుంది మరియు అప్పు బిల్లింగ్ క్రెడిట్ పరిమితులను ఖచ్చితంగా తనిఖీ చేస్తుంది.',
    cashCardTitle: 'నగదు బిల్లింగ్ (Cash)',
    cashCardDesc: 'కొత్త కస్టమర్, ఉన్న రైతు/కస్టమర్ లేదా వాక్-ఇన్ కస్టమర్ కోసం Cash, UPI లేదా బ్యాంక్ బదిలీతో వేగవంతమైన బిల్లింగ్.',
    openCashBilling: 'నగదు బిల్లింగ్ తెరవండి',
    creditCardTitle: 'అప్పు బిల్లింగ్ (Appu)',
    creditCardDesc: 'క్రెడిట్ ఆమోదం, అగ్రిమెంట్ మరియు యాక్టివ్ కల్చర్ ఉన్న నమోదిత రైతుల కోసం మాత్రమే క్రెడిట్ బిల్లింగ్.',
    openCreditBilling: 'అప్పు బిల్లింగ్ తెరవండి',
    customerType: 'కస్టమర్ రకం',
    newCustomer: 'కొత్త కస్టమర్',
    existingCustomer: 'ఉన్న కస్టమర్ / రైతు',
    walkInCustomer: 'వాక్-ఇన్ కస్టమర్',
    customerName: 'కస్టమర్ పేరు',
    mobileNumber: 'మొబైల్ నంబర్',
    addressVillage: 'చిరునామా / గ్రామం',
    whatsappNumber: 'వాట్సాప్ నంబర్ (ఐచ్ఛికం)',
    whatsappOptInLabel: 'వాట్సాప్‌లో ఇన్‌వాయిస్ PDF & వాడుక సూచనలకు కస్టమర్ సమ్మతించారు',
    saveCustomerBtn: 'కస్టమర్‌ను సేవ్ చేయండి',
    searchFarmerPlaceholder: 'పేరు, ఫోన్ లేదా FRM కోడ్ ద్వారా వెతకండి…',
    productsSection: 'ఉత్పత్తులు & పరిమాణం (FEFO)',
    searchProductPlaceholder: 'పేరు, బ్రాండ్ లేదా కోడ్ ద్వారా వెతకండి…',
    paymentMethod: 'చెల్లింపు విధానం',
    createCashBill: 'నగదు బిల్లు పూర్తి చేయండి',
    createCreditBill: 'అప్పు బిల్లు పూర్తి చేయండి',
    creatingBill: 'బిల్లు రూపొందిస్తోంది…',
    creditLimit: 'క్రెడిట్ పరిమితి',
    outstandingBalance: 'బాకీ మొత్తం',
    availableCredit: 'అందుబాటులో ఉన్న క్రెడిట్',
    agreementStatus: 'అగ్రిమెంట్ స్థితి',
    cultureCycle: 'యాక్టివ్ కల్చర్ సైకిల్',
    pondOptionalHint: 'చెరువు (పాండ్) ఎంపిక తప్పనిసరి కాదు',
    upfrontPaymentOptional: 'ముందస్తు పాక్షిక చెల్లింపు (ఐచ్ఛికం)',
    invoiceTitle: 'ఇన్‌వాయిస్ సిద్ధమైంది',
    printInvoice: 'ప్రింట్ / PDF',
    downloadPdf: 'PDF డౌన్‌లోడ్',
    sendWhatsapp: 'వాట్సాప్ పంపండి',
    retryWhatsapp: 'మళ్ళీ వాట్సాప్ పంపండి',
    manualWhatsappShare: 'మాన్యువల్ వాట్సాప్ షేర్',
    copyShareText: 'సందేశాన్ని కాపీ చేయండి',
    salesHistoryTitle: 'అమ్మకాల చరిత్ర',
    filterAll: 'అన్నీ',
    filterCash: 'నగదు',
    filterUpi: 'UPI',
    filterBank: 'బ్యాంక్',
    filterCredit: 'అప్పు',
    filterMixed: 'మిక్స్‌డ్',
    stockInwardTitle: 'స్టాక్ ఇన్‌వర్డ్ (PO → ఇన్‌వాయిస్ సమీక్ష)',
    stockInwardSub: 'సరఫరాదారు → పెండింగ్ PO → బ్రాండ్ → వర్గం → ఉత్పత్తి ఎంచుకోండి. అడ్మిన్ GRN ఆమోదం తర్వాతే అమ్మకపు స్టాక్ పెరుగుతుంది.',
    stepSupplier: '1. సరఫరాదారు *',
    stepPendingPo: '2. పెండింగ్ కొనుగోలు ఆర్డర్ (PO) *',
    stepBrand: '3. కంపెనీ / బ్రాండ్',
    stepCategory: '4. ఉత్పత్తి వర్గం',
    stepProduct: '5. ఉత్పత్తి (అడ్మిన్ మాస్టర్) *',
    invoiceHeaderTitle: 'సరఫరాదారు ఇన్‌వాయిస్ వివరాలు',
    addLineBtn: 'ఉత్పత్తి / బ్యాచ్ చేర్చండి',
    updateLineBtn: 'లైన్ నవీకరించండి',
    submitForReviewBtn: 'అడ్మిన్ సమీక్షకు పంపండి',
    submittedQueueTitle: 'సమర్పించిన ఇన్‌వాయిస్‌లు & PO సరిపోలిక',
    noStockUntilGrnNotice: 'సమర్పణపై వెంటనే స్టాక్ పెరగదు — అడ్మిన్ GRN పోస్ట్ చేసిన తర్వాతే స్టాక్ కలుపుతారు.',
    printReceivingChecklist: 'PO రిసీవింగ్ చెక్‌లిస్ట్ ప్రింట్',
    originalSubtotal: 'అసలు మొత్తం',
    productDiscount: 'ఉత్పత్తి తగ్గింపు',
    overallBillDiscount: 'బిల్లు మొత్తం తగ్గింపు',
    totalDiscountSaved: 'మొత్తం తగ్గింపు (Discount)',
    taxableAmount: 'పన్ను విధించదగిన మొత్తం',
    gstAmount: 'GST పన్ను',
    grandTotal: 'చెల్లించవలసిన మొత్తం',
    discountReason: 'డిస్కౌంట్ కారణం *',
    discountReasonPlaceholder: 'కారణం నమోదు చేయండి (ఉదా. పాత రైతు / ఎక్కువ పరిమాణం)',
    requestAdminApproval: 'అడ్మిన్ ఆమోదం కోసం పంపండి',
    discModeNone: 'తగ్గింపు లేదు',
    discModePercent: 'తగ్గింపు %',
    discModeAmount: 'తగ్గింపు ₹',
    approvalPendingBadge: 'అడ్మిన్ ఆమోదం కోసం వేచి ఉంది',
    approvalApprovedBadge: 'అడ్మిన్ ఆమోదించారు — బిల్లు పూర్తి చేయవచ్చు',
    taxInvoiceLabel: 'ట్యాక్స్ ఇన్‌వాయిస్',
    billOfSupplyLabel: 'బిల్ ఆఫ్ సప్లై',
    retailInvoiceLabel: 'రిటైల్ ఇన్‌వాయిస్',
  },
} as const;

export type StaffLabelKey = keyof typeof LABELS.en;

interface StaffI18nValue {
  lang: StaffLang;
  setLang: (l: StaffLang) => void;
  t: (k: StaffLabelKey) => string;
}

const StaffI18nContext = createContext<StaffI18nValue>({
  lang: 'en',
  setLang: () => {},
  t: (k) => LABELS.en[k],
});

const LANG_KEY = 'aquagrow_staff_lang';

export const StaffI18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<StaffLang>(() => {
    try {
      return localStorage.getItem(LANG_KEY) === 'te' ? 'te' : 'en';
    } catch {
      return 'en';
    }
  });

  const setLang = (next: StaffLang) => {
    setLangState(next);
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const t = (key: StaffLabelKey) => LABELS[lang][key] ?? LABELS.en[key];

  return React.createElement(
    StaffI18nContext.Provider,
    { value: { lang, setLang, t } },
    children
  );
};

export const useStaffI18n = () => useContext(StaffI18nContext);
