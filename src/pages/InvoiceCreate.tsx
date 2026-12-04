import React from 'react';
import { Navigate } from 'react-router-dom';

/** Legacy /invoice component replaced by /invoice/select (/invoice/cash & /invoice/credit). */
export default function InvoiceCreate() {
  return <Navigate to="/invoice/select" replace />;
}
