import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { canAccessStaffPage, canReceiveStock, hasStaffPermission } from '../src/utils/staffAccess.ts';
import { isFinancialStaffRole } from '../src/utils/stockInwardHelpers.ts';

const user = (permissions?: string[], role = 'billing_staff', active = true) => ({ permissions, role, active });

test('billing staff assigned purchase permissions can open and receive POs without financial role', () => {
  const cashier = user(['sales:view', 'sales:create', 'products:view', 'farmers:view', 'purchases:view', 'purchases:receive']);
  assert.equal(canAccessStaffPage(cashier, '/invoice/cash'), true);
  assert.equal(canAccessStaffPage(cashier, '/invoice/credit'), true);
  assert.equal(canAccessStaffPage(cashier, '/stock-inward'), true);
  assert.equal(canReceiveStock(cashier), true);
  assert.equal(isFinancialStaffRole(cashier.role), false);
  assert.equal(hasStaffPermission(cashier, 'purchases:rates:view'), false);
});

test('stock view, submit, direct navigation and no access remain distinct', () => {
  assert.equal(canAccessStaffPage(user(['purchases:view']), '/stock-inward'), true);
  assert.equal(canReceiveStock(user(['purchases:view'])), false);
  assert.equal(canReceiveStock(user(['purchases:receive'])), false);
  assert.equal(canAccessStaffPage(user(['purchases:receive']), '/stock-inward'), false);
  assert.equal(canAccessStaffPage(user(['purchases:view'], 'stock_staff'), '/products'), false);
  assert.equal(canAccessStaffPage(user(['purchases:view']), '/stock-inward/'), true);
  assert.equal(canAccessStaffPage(user(['purchases:view']), '/invoice/cash'), false);
});

test('empty and missing effective grants do not fall back to privileged role names', () => {
  for (const permissions of [[], undefined]) {
    const manager = user(permissions, 'owner');
    assert.equal(hasStaffPermission(manager, 'purchases:view'), false);
    assert.equal(canAccessStaffPage(manager, '/stock-inward'), false);
    assert.equal(canAccessStaffPage(manager, '/harvests'), false);
    assert.equal(canAccessStaffPage(manager, '/buyer-payments'), false);
    assert.equal(canAccessStaffPage(manager, '/'), true);
  }
  assert.equal(canAccessStaffPage(user(['purchases:view'], 'stock_staff', false), '/stock-inward'), false);
  assert.equal(canAccessStaffPage(null, '/'), false);
});

test('every existing staff feature route uses effective permission checks', () => {
  const cases: [string, string[]][] = [
    ['/products', ['products:view']],
    ['/invoice', ['sales:view', 'sales:create', 'products:view', 'farmers:view']],
    ['/invoice/select', ['sales:view', 'sales:create', 'products:view', 'farmers:view']],
    ['/invoice/cash', ['sales:view', 'sales:create', 'products:view', 'farmers:view']],
    ['/invoice/credit', ['sales:view', 'sales:create', 'products:view', 'farmers:view']],
    ['/sales-bills', ['sales:view']],
    ['/payments', ['sales:view', 'sales:create']],
    ['/credit', ['farmers:view', 'sales:view', 'finance:ledger:view', 'farmers:credit:manage']],
    ['/farmers', ['farmers:view']],
    ['/cultures', ['farmers:view', 'cultures:manage']],
    ['/buyers', ['buyers:view']],
    ['/day-close', ['dayclose:submit', 'products:view']],
    ['/harvests', ['harvests:view']],
    ['/harvest-draft', ['harvests:view']],
    ['/buyer-payments', ['buyer_payments:view']],
    ['/statement', ['farmers:view', 'finance:ledger:view']],
    ['/stock-inward', ['purchases:view']],
  ];
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  const featureRoutes = [...app.matchAll(/<Route path="([^"]+)"/g)]
    .map(match => match[1]).filter(route => route !== '/login' && route !== '*').map(route => '/' + route);
  assert.deepEqual(new Set(featureRoutes), new Set(cases.map(([route]) => route)));
  for (const [route, grants] of cases) {
    assert.equal(canAccessStaffPage(user(grants), route), true, route);
    for (const grant of grants) {
      assert.equal(canAccessStaffPage(user(grants.filter(p => p !== grant), 'owner'), route), false, route + ' without ' + grant);
    }
  }
});

test('sidebar, dashboard and protected route reuse the same check; receiving form and mutations are gated', () => {
  assert.match(fs.readFileSync('src/components/Layout.tsx', 'utf8'), /filter\(item => canAccessStaffPage\(user, item.path\)\)/);
  assert.match(fs.readFileSync('src/pages/Dashboard.tsx', 'utf8'), /filter\(item => canAccessStaffPage\(user, item.path\)\)/);
  assert.match(fs.readFileSync('src/components/ProtectedRoute.tsx', 'utf8'), /!canAccessStaffPage\(user, pathname\)/);
  const inward = fs.readFileSync('src/pages/StockInward.tsx', 'utf8');
  assert.match(inward, /const canReceive = canReceiveStock\(user\)/);
  assert.match(inward, /handleSubmitInvoice = async[\s\S]*?if \(!canReceive\) return;/);
  assert.match(inward, /Invoice Header Fields \*\/\}\s*\{canReceive && <>/);
  assert.match(inward, /Batch Entry \*\/\}\s*\{canReceive && <>/);
});

test('PO workspace exposes present/history, selected PO receipts, and independent logistics permissions', () => {
  const page = fs.readFileSync('src/pages/StockInward.tsx', 'utf8');
  const logistics = fs.readFileSync('src/components/StaffPoLogistics.tsx', 'utf8');
  assert.match(page, /api\.get\('\/shop\/stock-inward\/pending-pos'\)/);
  assert.match(page, /api\.get\('\/shop\/stock-inward\/history-pos'\)/);
  assert.match(page, /purchaseOrderId: selectedPoId/);
  assert.match(page, /hasStaffPermission\(user, "purchases:logistics:manage"\) && tab === "present"/);
  assert.match(page, /canReceiveStock\(user\) && tab === "present"/);
  assert.doesNotMatch(page, /inward-supplier-select|inward-brand-select|inward-category-select/);
  assert.match(logistics, /reportedCostsPaise: parsed/);
  assert.match(logistics, /expectedCostRevision/);
});
