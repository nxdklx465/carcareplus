'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Loader2,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { formatCurrency, formatPhoneDisplay } from '@/lib/date-utils';
import {
  adjustInventoryStock,
  createWashPass,
  deleteInventoryItem,
  deleteWashPass,
  listInventoryItems,
  listWashPasses,
  upsertInventoryItem,
  useWashPassCredit,
} from '@/lib/ops-store';
import {
  INVENTORY_CATEGORY_LABELS,
  type InventoryCategory,
  type InventoryItem,
  type WashPass,
} from '@/types/booking';

const PASS_PRESETS = [
  { label: 'เหมาล้างสี-ดูดฝุ่น 5 แถม 1 (6 ครั้ง)', credits: 6, price: 990 },
  { label: 'เหมาล้างสี+เคลือบ 5 แถม 1 (6 ครั้ง)', credits: 6, price: 1890 },
  { label: 'เหมาล้าง 10 แถม 2 (12 ครั้ง)', credits: 12, price: 1850 },
];

export function WashPassInventoryManager() {
  const [subTab, setSubTab] = useState<'passes' | 'inventory'>('passes');
  const [passes, setPasses] = useState<WashPass[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Wash Pass Form
  const [passSearch, setPassSearch] = useState('');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custPlate, setCustPlate] = useState('');
  const [pkgName, setPkgName] = useState('เหมาล้างสี-ดูดฝุ่น 5 แถม 1 (6 ครั้ง)');
  const [totalCredits, setTotalCredits] = useState('6');
  const [pricePaid, setPricePaid] = useState('990');
  const [expiresAt, setExpiresAt] = useState('');

  // Inventory Form
  const [invName, setInvName] = useState('');
  const [invCategory, setInvCategory] = useState<InventoryCategory>('accessory');
  const [invUnit, setInvUnit] = useState('ชิ้น');
  const [invQty, setInvQty] = useState('10');
  const [invMin, setInvMin] = useState('3');
  const [invPrice, setInvPrice] = useState('350');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [pList, iList] = await Promise.all([listWashPasses(), listInventoryItems()]);
      setPasses(pList);
      setInventory(iList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'โหลดข้อมูลไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreatePass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-pass');
    setNotice(null);
    setError(null);
    try {
      await createWashPass({
        customer_name: custName,
        customer_phone: custPhone,
        license_plate: custPlate,
        package_name: pkgName,
        total_credits: Number(totalCredits) || 6,
        price_paid: Number(pricePaid) || 0,
        expires_at: expiresAt || null,
      });
      setCustName('');
      setCustPhone('');
      setCustPlate('');
      setNotice('เปิดแพ็กเกจเหมาล้างรถให้ลูกค้าเรียบร้อยแล้ว');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'สร้างแพ็กเกจไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleUseCredit = async (pass: WashPass, delta: number) => {
    setBusyId(pass.id);
    setNotice(null);
    setError(null);
    try {
      const updated = await useWashPassCredit(pass, delta);
      setNotice(
        delta > 0
          ? `ตัดสิทธิ์ 1 ครั้งให้ ${pass.customer_name} แล้ว (คงเหลือ ${updated.total_credits - updated.used_credits}/${updated.total_credits} ครั้ง)`
          : `คืนสิทธิ์ 1 ครั้งให้ ${pass.customer_name} แล้ว`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ปรับสิทธิ์ไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyId('create-inv');
    setNotice(null);
    setError(null);
    try {
      await upsertInventoryItem({
        name: invName,
        category: invCategory,
        unit: invUnit,
        stock_qty: Number(invQty) || 0,
        min_stock: Number(invMin) || 3,
        unit_price: Number(invPrice) || 0,
      });
      setInvName('');
      setNotice('เพิ่มสินค้าเข้าสต็อกเรียบร้อยแล้ว');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'เพิ่มสินค้าไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdjustStock = async (item: InventoryItem, delta: number) => {
    setBusyId(item.id);
    try {
      await adjustInventoryStock(item, delta, delta > 0 ? 'เติมสต็อก' : 'เบิกใช้งาน');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ปรับสต็อกไม่สำเร็จ');
    } finally {
      setBusyId(null);
    }
  };

  const lowStockItems = inventory.filter((i) => i.stock_qty <= i.min_stock);
  const filteredPasses = passes.filter((p) => {
    const q = passSearch.trim().toLowerCase();
    if (!q) return true;
    return `${p.customer_name} ${p.customer_phone} ${p.license_plate} ${p.package_name}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-5">
      {/* Sub-tab Switcher */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setSubTab('passes')}
          className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-bold transition ${
            subTab === 'passes'
              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-xs'
              : 'border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          <span>แพ็กเกจเหมาล้างรถ ({passes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('inventory')}
          className={`flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border px-4 text-sm font-bold transition ${
            subTab === 'inventory'
              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-xs'
              : 'border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50'
          }`}
        >
          <Package className="h-4 w-4" />
          <span>สต็อกอะไหล่ & น้ำยา ({inventory.length})</span>
          {lowStockItems.length > 0 && (
            <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[11px] font-bold text-white">
              ใกล้หมด {lowStockItems.length}
            </span>
          )}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SUB-TAB 1: WASH PASSES */}
      {subTab === 'passes' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreatePass}
            className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <h2 className="text-lg font-bold text-[#0F172A]">เปิดบัตรแพ็กเกจเหมาให้ลูกค้าใหม่</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              ลูกค้าสามารถดูจำนวนครั้งคงเหลือได้เองในหน้าเช็กสถานะ และแอดมินกดตัดสิทธิ์ทีละครั้งได้ทันที
            </p>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {PASS_PRESETS.map((pr) => (
                <button
                  key={pr.label}
                  type="button"
                  onClick={() => {
                    setPkgName(pr.label);
                    setTotalCredits(String(pr.credits));
                    setPricePaid(String(pr.price));
                  }}
                  className="rounded-xl border border-blue-200 bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100"
                >
                  {pr.label} • ฿{formatCurrency(pr.price)}
                </button>
              ))}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="ชื่อลูกค้า *"
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm text-[#0F172A]"
              />
              <input
                type="tel"
                required
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                placeholder="เบอร์โทร 10 หลัก *"
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F172A]"
              />
              <input
                type="text"
                value={custPlate}
                onChange={(e) => setCustPlate(e.target.value)}
                placeholder="ทะเบียนรถ (ไม่บังคับ)"
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm text-[#0F172A]"
              />
              <input
                type="text"
                required
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
                placeholder="ชื่อแพ็กเกจเหมา *"
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm text-[#0F172A] sm:col-span-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={1}
                  required
                  value={totalCredits}
                  onChange={(e) => setTotalCredits(e.target.value)}
                  placeholder="จำนวนครั้ง"
                  className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F172A]"
                />
                <input
                  type="number"
                  min={0}
                  required
                  value={pricePaid}
                  onChange={(e) => setPricePaid(e.target.value)}
                  placeholder="ราคา (฿)"
                  className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F172A]"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold">วันหมดอายุ (ไม่บังคับ):</span>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-slate-200 px-2.5 text-xs font-semibold text-[#0F172A]"
                />
              </div>
              <button
                type="submit"
                disabled={busyId === 'create-pass'}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                {busyId === 'create-pass' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>เปิดบัตรแพ็กเกจเหมา</span>
              </button>
            </div>
          </form>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">
                บัตรแพ็กเกจลูกค้าทั้งหมด ({filteredPasses.length})
              </h3>
              <div className="relative sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={passSearch}
                  onChange={(e) => setPassSearch(e.target.value)}
                  placeholder="ค้นหาชื่อ, เบอร์, ทะเบียน..."
                  className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-9 pr-3 text-xs text-[#0F172A]"
                />
              </div>
            </div>

            {loading ? (
              <div className="py-8 text-center text-sm text-slate-500">กำลังโหลด...</div>
            ) : filteredPasses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                ยังไม่มีลูกค้าถือแพ็กเกจเหมา
              </div>
            ) : (
              <div className="space-y-3">
                {filteredPasses.map((pass) => {
                  const remaining = Math.max(0, pass.total_credits - pass.used_credits);
                  const pct = Math.min(100, Math.round((remaining / pass.total_credits) * 100));
                  return (
                    <div
                      key={pass.id}
                      className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-base font-bold text-[#0F172A]">{pass.customer_name}</p>
                            <span className="text-xs font-bold text-[#1D4ED8] tabular-nums">
                              {formatPhoneDisplay(pass.customer_phone)}
                            </span>
                            {pass.license_plate && (
                              <span className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-xs font-extrabold text-[#0F172A]">
                                {pass.license_plate}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs font-semibold text-slate-600">
                            {pass.package_name} • จ่ายแล้ว ฿{formatCurrency(pass.price_paid)}
                          </p>
                        </div>

                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
                            remaining > 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-600'
                          }`}
                        >
                          คงเหลือ {remaining} / {pass.total_credits} ครั้ง
                        </span>
                      </div>

                      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-[#1D4ED8] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === pass.id || remaining <= 0}
                          onClick={() => void handleUseCredit(pass, 1)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white hover:bg-[#1E40AF] disabled:opacity-40"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          <span>ตัดสิทธิ์ใช้ 1 ครั้ง</span>
                        </button>
                        {pass.used_credits > 0 && (
                          <button
                            type="button"
                            disabled={busyId === pass.id}
                            onClick={() => void handleUseCredit(pass, -1)}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>คืน 1 ครั้ง</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === pass.id}
                          onClick={() => void deleteWashPass(pass.id).then(loadAll)}
                          className="ml-auto rounded-xl border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
                          title="ลบแพ็กเกจ"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: ACCESSORIES & CHEMICALS INVENTORY */}
      {subTab === 'inventory' && (
        <div className="space-y-5">
          {lowStockItems.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm font-bold text-rose-900">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              <div>
                <p>แจ้งเตือนสินค้า/น้ำยาใกล้หมด ({lowStockItems.length} รายการ):</p>
                <p className="mt-0.5 text-xs font-semibold text-rose-700">
                  {lowStockItems.map((i) => `${i.name} (เหลือ ${i.stock_qty} ${i.unit})`).join(' • ')}
                </p>
              </div>
            </div>
          )}

          <form
            onSubmit={handleAddInventory}
            className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
          >
            <h2 className="text-lg font-bold text-[#0F172A]">เพิ่มสินค้า / อะไหล่ประดับยนต์ / น้ำยาเข้าสต็อก</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              สินค้าที่เพิ่มที่นี่สามารถเลือกเพิ่มลงบิลคิวรถหน้างานเพื่อตัดสต็อกอัตโนมัติได้ทันที
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-6">
              <input
                type="text"
                required
                value={invName}
                onChange={(e) => setInvName(e.target.value)}
                placeholder="ชื่อสินค้า เช่น หลอดไฟหน้า LED / ใบปัดน้ำฝน / โฟมล้างรถ"
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm text-[#0F172A] sm:col-span-3"
              />
              <select
                value={invCategory}
                onChange={(e) => setInvCategory(e.target.value as InventoryCategory)}
                className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-[#0F172A] sm:col-span-2"
              >
                {(Object.keys(INVENTORY_CATEGORY_LABELS) as InventoryCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {INVENTORY_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={invUnit}
                onChange={(e) => setInvUnit(e.target.value)}
                placeholder="หน่วย เช่น ชิ้น/คู่/แกลลอน"
                className="min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm text-[#0F172A]"
              />

              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-500">จำนวนคงเหลือ</label>
                <input
                  type="number"
                  min={0}
                  value={invQty}
                  onChange={(e) => setInvQty(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F172A]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-500">แจ้งเตือนเมื่อเหลือต่ำกว่า</label>
                <input
                  type="number"
                  min={0}
                  value={invMin}
                  onChange={(e) => setInvMin(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F172A]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-slate-500">ราคาขายหน้าร้าน (฿)</label>
                <input
                  type="number"
                  min={0}
                  value={invPrice}
                  onChange={(e) => setInvPrice(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3 text-sm font-bold text-[#0F172A]"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={busyId === 'create-inv'}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                {busyId === 'create-inv' ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>เพิ่มรายการสต็อก</span>
              </button>
            </div>
          </form>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6">
            <h3 className="mb-4 text-base font-bold text-[#0F172A]">
              รายการสต็อกทั้งหมด ({inventory.length})
            </h3>

            {inventory.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 py-10 text-center text-sm text-slate-500">
                ยังไม่มีสินค้าในสต็อก — เพิ่มรายการด้านบนได้เลยครับ
              </div>
            ) : (
              <div className="space-y-2.5">
                {inventory.map((item) => {
                  const isLow = item.stock_qty <= item.min_stock;
                  return (
                    <div
                      key={item.id}
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${
                        isLow
                          ? 'border-rose-200 bg-rose-50/50'
                          : 'border-slate-200 bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-[#0F172A]">{item.name}</p>
                          <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            {INVENTORY_CATEGORY_LABELS[item.category]}
                          </span>
                          {isLow && (
                            <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                              ใกล้หมด!
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600 tabular-nums">
                          ราคาขาย ฿{formatCurrency(item.unit_price)} / {item.unit} • เตือนเมื่อ ≤{' '}
                          {item.min_stock} {item.unit}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === item.id || item.stock_qty <= 0}
                          onClick={() => void handleAdjustStock(item, -1)}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                          title="ลด 1"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span
                          className={`min-w-[68px] text-center text-base font-extrabold tabular-nums ${
                            isLow ? 'text-rose-700' : 'text-[#0F172A]'
                          }`}
                        >
                          {item.stock_qty} <span className="text-xs font-medium">{item.unit}</span>
                        </span>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleAdjustStock(item, 1)}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-200 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-blue-100"
                          title="เพิ่ม 1"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleAdjustStock(item, 5)}
                          className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          +5
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteInventoryItem(item.id).then(loadAll)}
                          className="rounded-xl border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
                          title="ลบรายการ"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
