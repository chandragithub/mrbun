import React, { useMemo, useState } from 'react';
import {
  Award,
  Banknote,
  Calendar,
  CheckCircle2,
  Eye,
  FileText,
  IndianRupee,
  Printer,
  ShieldCheck,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { DeliveryPartner, Order } from '../types';
import { dbService } from '../services/db';
import { useDialog } from '../context/DialogContext';
import { useSettings } from '../context/SettingsContext';
import {
  buildDeliveryPartnerReports,
  PartnerPerformanceReport,
  toLocalDateKey,
} from '../utils/deliveryDispatch';
import { RightSideDrawer } from './RightSideDrawer';

interface AdminDeliveryPartnerReportSectionProps {
  partners: DeliveryPartner[];
  orders: Order[];
  onRefreshPartners: () => Promise<void>;
  onViewDoc: (title: string, partnerName: string, docNumber: string, rawUrl?: string) => void;
  onFlash: (msg: string) => void;
}

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'DP';

const PartnerAvatar: React.FC<{ partner: Pick<DeliveryPartner, 'name' | 'photoImage'>; size?: 'sm' | 'md' | 'lg' }> = ({
  partner,
  size = 'md',
}) => {
  const dims =
    size === 'sm' ? 'w-9 h-9 text-xs' : size === 'lg' ? 'w-20 h-20 text-2xl' : 'w-11 h-11 text-sm';

  if (partner.photoImage) {
    return (
      <img
        src={partner.photoImage}
        alt={partner.name}
        className={`${dims} rounded-2xl object-cover border border-slate-200 shadow-xs shrink-0 bg-slate-100`}
      />
    );
  }
  return (
    <div
      className={`${dims} rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-black flex items-center justify-center shadow-xs shrink-0`}
    >
      {getInitials(partner.name)}
    </div>
  );
};

export const AdminDeliveryPartnerReportSection: React.FC<AdminDeliveryPartnerReportSectionProps> = ({
  partners,
  orders,
  onRefreshPartners,
  onViewDoc,
  onFlash,
}) => {
  const { showAlert, showConfirm } = useDialog();
  const { settings } = useSettings();

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [showAllDates, setShowAllDates] = useState<boolean>(false);
  const [partnerFilter, setPartnerFilter] = useState<string>('all');

  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});
  const [savingPartnerId, setSavingPartnerId] = useState<string | null>(null);
  const [overallReportPartnerId, setOverallReportPartnerId] = useState<string | null>(null);

  const effectiveDateKey = showAllDates ? '' : selectedDate;

  const { partnerReports, dailyDeliveriesAll } = useMemo(
    () => buildDeliveryPartnerReports(partners, orders, effectiveDateKey),
    [partners, orders, effectiveDateKey]
  );

  const filteredDailyDeliveries = useMemo(
    () =>
      partnerFilter === 'all'
        ? dailyDeliveriesAll
        : dailyDeliveriesAll.filter((d) => d.partnerId === partnerFilter),
    [dailyDeliveriesAll, partnerFilter]
  );

  const totalCompletedDay = filteredDailyDeliveries.filter((d) => d.orderStatus === 'delivered').length;
  const totalDayEstimatedPayout = filteredDailyDeliveries
    .filter((d) => d.orderStatus === 'delivered')
    .reduce((sum, d) => sum + d.estimatedPayout, 0);
  const totalDayOrderValue = filteredDailyDeliveries.reduce((sum, d) => sum + d.orderTotal, 0);
  const totalPayableAllPartners = partnerReports.reduce((sum, r) => sum + r.balancePayable, 0);

  const selectedOverallReport: PartnerPerformanceReport | null = useMemo(
    () => partnerReports.find((r) => r.partner.id === overallReportPartnerId) || null,
    [partnerReports, overallReportPartnerId]
  );

  const handleSaveRate = async (rep: PartnerPerformanceReport) => {
    const raw = rateDrafts[rep.partner.id];
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      await showAlert('Please enter a valid positive amount per delivery (₹).');
      return;
    }
    setSavingPartnerId(rep.partner.id);
    try {
      await dbService.updateDeliveryPartnerPayout(rep.partner.id, { payoutPerDelivery: parsed });
      await onRefreshPartners();
      onFlash(`Updated per-delivery rate for ${rep.partner.name} to ₹${parsed}/delivery.`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to update payout rate.');
    } finally {
      setSavingPartnerId(null);
    }
  };

  const handleSettleBalance = async (rep: PartnerPerformanceReport) => {
    if (rep.balancePayable <= 0) {
      await showAlert(`${rep.partner.name} has ₹0 pending payout balance.`);
      return;
    }
    const ok = await showConfirm({
      title: 'Settle Delivery Partner Payout',
      message: `Mark ₹${rep.balancePayable.toFixed(2)} as PAID & SETTLED to ${rep.partner.name} (${rep.partner.phone})?`,
      confirmText: `Settle ₹${rep.balancePayable.toFixed(0)}`,
    });
    if (!ok) return;

    setSavingPartnerId(rep.partner.id);
    try {
      await dbService.updateDeliveryPartnerPayout(rep.partner.id, {
        addSettledAmount: rep.balancePayable,
      });
      await onRefreshPartners();
      onFlash(`Settled ₹${rep.balancePayable.toFixed(2)} to ${rep.partner.name}!`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to record payout settlement.');
    } finally {
      setSavingPartnerId(null);
    }
  };

  const handlePrintOverallReport = (rep: PartnerPerformanceReport) => {
    const win = window.open('', '_blank', 'width=820,height=900');
    if (!win) {
      alert('Please allow popups to print the delivery partner report.');
      return;
    }
    const photoSrc = rep.partner.photoImage
      ? rep.partner.photoImage.startsWith('/')
        ? `${window.location.origin}${rep.partner.photoImage}`
        : rep.partner.photoImage
      : '';

    const rowsHtml = rep.allDeliveredOrders
      .map(
        (d, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td>${d.dateKey}</td>
          <td>${d.orderId}</td>
          <td>${d.customerName} (${d.customerPhone})</td>
          <td style="text-transform:uppercase;">${d.paymentMethod}</td>
          <td style="text-align:right;">₹${d.orderTotal.toFixed(2)}</td>
          <td style="text-align:right;font-weight:bold;">₹${d.estimatedPayout.toFixed(2)}</td>
        </tr>`
      )
      .join('');

    win.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Delivery Partner Report - ${rep.partner.name}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
    .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; }
    .profile { display: flex; align-items: center; gap: 14px; }
    .avatar { width: 76px; height: 76px; border-radius: 12px; object-fit: cover; border: 2px solid #cbd5e1; }
    .initials { width: 76px; height: 76px; border-radius: 12px; background: #d97706; color: #fff; font-size: 26px; font-weight: bold; display: flex; align-items: center; justify-content: center; }
    .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px; background: #f8fafc; }
    .card .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: bold; }
    .card .val { font-size: 18px; font-weight: 800; margin-top: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  </style>
</head>
<body>
  <div class="header">
    <div class="profile">
      ${photoSrc ? `<img src="${photoSrc}" class="avatar" alt="${rep.partner.name}" />` : `<div class="initials">${getInitials(rep.partner.name)}</div>`}
      <div>
        <h2 style="margin:0 0 4px 0;">${rep.partner.name} (Rank #${rep.rank})</h2>
        <div>Phone: ${rep.partner.phone} ${rep.partner.vehicleNumber ? `• Vehicle: ${rep.partner.vehicleNumber}` : ''}</div>
        <div>Aadhar: ${rep.partner.aadharNumber} • PAN: ${rep.partner.panNumber}</div>
        <div>Status: ${rep.partner.verificationStatus.toUpperCase()} • Rate: ₹${rep.payoutRate}/delivery</div>
      </div>
    </div>
    <div style="text-align:right;">
      <div style="font-weight:bold;font-size:15px;">${settings.brandName || 'Mr Bun & Brew'}</div>
      <div>Overall Delivery Partner Report</div>
      <div style="color:#64748b;font-size:11px;">Generated: ${new Date().toLocaleString('en-IN')}</div>
    </div>
  </div>

  <div class="cards">
    <div class="card"><div class="lbl">Deliveries Completed</div><div class="val">${rep.totalDeliveredCount}</div></div>
    <div class="card"><div class="lbl">Gross Payout Earned</div><div class="val">₹${rep.totalEarnedAmount.toFixed(2)}</div></div>
    <div class="card"><div class="lbl">Already Paid</div><div class="val">₹${rep.settledAmount.toFixed(2)}</div></div>
    <div class="card" style="background:#ecfdf5;border-color:#6ee7b7;"><div class="lbl">Balance To Be Paid</div><div class="val" style="color:#065f46;">₹${rep.balancePayable.toFixed(2)}</div></div>
  </div>

  <h3 style="margin:0 0 6px 0;">Completed Deliveries Ledger (${rep.allDeliveredOrders.length})</h3>
  <table>
    <thead>
      <tr>
        <th>#</th>
        <th>Date</th>
        <th>Order ID</th>
        <th>Customer</th>
        <th>Mode</th>
        <th style="text-align:right;">Order Value</th>
        <th style="text-align:right;">Est. Payout</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="7" style="text-align:center;">No completed deliveries recorded yet.</td></tr>'}
    </tbody>
  </table>
  <script>window.onload = function(){ window.focus(); window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <Calendar className="w-4 h-4 text-amber-600" />
            <input
              type="date"
              value={selectedDate}
              disabled={showAllDates}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setShowAllDates(false);
              }}
              className="text-xs font-bold bg-transparent outline-none disabled:opacity-40"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedDate(todayKey);
              setShowAllDates(false);
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
              !showAllDates && selectedDate === todayKey
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-amber-400'
            }`}
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setShowAllDates((prev) => !prev)}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
              showAllDates
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-slate-700 border-slate-200 hover:border-amber-400'
            }`}
          >
            All Dates
          </button>
        </div>

        <select
          value={partnerFilter}
          onChange={(e) => setPartnerFilter(e.target.value)}
          className="text-xs font-bold px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50"
        >
          <option value="all">All Delivery Partners ({partners.length})</option>
          {partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.phone})
            </option>
          ))}
        </select>
      </div>

      {/* Report Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500 uppercase">
            {showAllDates ? 'Total Completed Deliveries' : `Deliveries (${selectedDate})`}
          </p>
          <p className="text-2xl font-black text-slate-900 mt-1">{totalCompletedDay}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {filteredDailyDeliveries.length} assigned in range
          </p>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-blue-800 uppercase">Order Value Delivered</p>
          <p className="text-2xl font-black text-blue-950 mt-1">₹{totalDayOrderValue.toLocaleString('en-IN')}</p>
          <p className="text-[11px] text-blue-700 mt-0.5">Selected period food value</p>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-amber-800 uppercase">Est. Period Delivery Payout</p>
          <p className="text-2xl font-black text-amber-950 mt-1">₹{totalDayEstimatedPayout.toFixed(0)}</p>
          <p className="text-[11px] text-amber-700 mt-0.5">Per-delivery rider estimate</p>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-emerald-800 uppercase">Total Balance To Be Paid</p>
          <p className="text-2xl font-black text-emerald-950 mt-1">₹{totalPayableAllPartners.toFixed(0)}</p>
          <p className="text-[11px] text-emerald-700 mt-0.5">Unsettled amount due to riders</p>
        </div>
      </div>

      {/* 1. Delivery Partner Ranking & Total Payout Ledger */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-600" />
              <span>Delivery Partner Ranking, Photo Profile &amp; Amount To Be Paid</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Ranked by verified status, completed deliveries &amp; volume. Edit per-delivery ₹ rate or settle payable balances.
            </p>
          </div>
        </div>

        {partnerReports.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">No delivery partners found yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Partner &amp; Photo</th>
                  <th className="py-3 px-4 text-center">Delivered (Day / Total)</th>
                  <th className="py-3 px-4 text-right">Order Value</th>
                  <th className="py-3 px-4">Rate / Delivery</th>
                  <th className="py-3 px-4 text-right">Earned / Paid</th>
                  <th className="py-3 px-4 text-right">Amount To Pay</th>
                  <th className="py-3 px-4 text-right">Report &amp; Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partnerReports.map((rep) => {
                  const medal =
                    rep.rank === 1 ? '🥇 #1' : rep.rank === 2 ? '🥈 #2' : rep.rank === 3 ? '🥉 #3' : `#${rep.rank}`;
                  const draftVal = rateDrafts[rep.partner.id] ?? String(rep.payoutRate);

                  return (
                    <tr key={rep.partner.id} className="hover:bg-amber-50/30 transition">
                      <td className="py-3 px-4 align-middle whitespace-nowrap">
                        <span
                          className={`inline-flex items-center font-black px-2.5 py-1 rounded-xl text-xs ${
                            rep.rank === 1
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : rep.rank === 2
                              ? 'bg-slate-200 text-slate-800'
                              : rep.rank === 3
                              ? 'bg-orange-100 text-orange-900'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {medal}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-1 font-mono">Score {rep.rankScore}</p>
                      </td>

                      <td className="py-3 px-4 align-middle">
                        <div className="flex items-center gap-3 min-w-[200px]">
                          <PartnerAvatar partner={rep.partner} size="md" />
                          <div className="min-w-0">
                            <p className="font-black text-slate-900 truncate">{rep.partner.name}</p>
                            <p className="text-[11px] text-slate-600 font-mono">{rep.partner.phone}</p>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span
                                className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded-full ${
                                  rep.partner.verificationStatus === 'verified'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {rep.partner.verificationStatus}
                              </span>
                              {rep.partner.vehicleNumber && (
                                <span className="text-[10px] font-mono text-slate-500">
                                  🛵 {rep.partner.vehicleNumber}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-middle text-center whitespace-nowrap">
                        <p className="text-sm font-black text-slate-900">
                          {rep.dailyDeliveredCount} <span className="text-slate-400 font-bold">/ {rep.totalDeliveredCount}</span>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {rep.completionRate}% success • {rep.totalActiveCount} active
                        </p>
                      </td>

                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                        <p className="font-bold text-slate-900">₹{rep.totalOrderValueDelivered.toLocaleString('en-IN')}</p>
                        <p className="text-[10px] text-slate-500">COD: ₹{rep.codCollectedAmount.toLocaleString('en-IN')}</p>
                      </td>

                      <td className="py-3 px-4 align-middle whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <span className="text-slate-400 font-bold">₹</span>
                          <input
                            type="number"
                            min={1}
                            value={draftVal}
                            onChange={(e) =>
                              setRateDrafts((prev) => ({ ...prev, [rep.partner.id]: e.target.value }))
                            }
                            className="w-16 text-xs font-mono font-bold px-2 py-1 rounded-lg border border-slate-200 bg-white"
                          />
                          <button
                            type="button"
                            disabled={savingPartnerId === rep.partner.id}
                            onClick={() => handleSaveRate(rep)}
                            className="px-2 py-1 rounded-lg text-[10px] font-bold bg-slate-900 hover:bg-slate-700 text-white disabled:opacity-50"
                          >
                            Save
                          </button>
                        </div>
                      </td>

                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                        <p className="font-bold text-slate-900">₹{rep.totalEarnedAmount.toFixed(0)}</p>
                        <p className="text-[10px] text-emerald-700">Paid: ₹{rep.settledAmount.toFixed(0)}</p>
                      </td>

                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                        <span
                          className={`inline-block text-sm font-black px-2.5 py-1 rounded-xl ${
                            rep.balancePayable > 0
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          ₹{rep.balancePayable.toFixed(0)}
                        </span>
                      </td>

                      <td className="py-3 px-4 align-middle text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setOverallReportPartnerId(rep.partner.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold text-[11px] inline-flex items-center gap-1"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Overall Report</span>
                          </button>
                          {rep.balancePayable > 0 && (
                            <button
                              type="button"
                              disabled={savingPartnerId === rep.partner.id}
                              onClick={() => handleSettleBalance(rep)}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>Settle</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. Daily Order Deliveries with Estimated Price for Each Delivery */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-blue-600" />
              <span>
                Daily Order Deliveries &amp; Estimated Price per Delivery{' '}
                {showAllDates ? '(All Dates)' : `(${selectedDate})`}
              </span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Itemized order log with customer address, order amount, delivery fee, and estimated rider payout for each delivery.
            </p>
          </div>
        </div>

        {filteredDailyDeliveries.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No deliveries assigned to partners for {showAllDates ? 'any date' : selectedDate}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                <tr>
                  <th className="py-3 px-4">Order &amp; Date</th>
                  <th className="py-3 px-4">Delivery Partner</th>
                  <th className="py-3 px-4">Customer &amp; Address</th>
                  <th className="py-3 px-4">Status &amp; Mode</th>
                  <th className="py-3 px-4 text-right">Order Cost</th>
                  <th className="py-3 px-4 text-right">Est. Delivery Payout</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDailyDeliveries.map((item) => (
                  <tr key={item.orderId} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span className="font-mono font-bold text-[11px] bg-slate-900 text-white px-2 py-0.5 rounded-lg">
                        {item.orderId}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-1">
                        {new Date(item.createdAt).toLocaleString('en-IN')}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="flex items-center gap-2">
                        <PartnerAvatar
                          partner={{ name: item.partnerName, photoImage: item.partnerPhoto }}
                          size="sm"
                        />
                        <div>
                          <p className="font-bold text-slate-900">{item.partnerName}</p>
                          <p className="text-[10px] font-mono text-slate-500">{item.partnerPhone}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top max-w-[260px]">
                      <p className="font-bold text-slate-900">
                        {item.customerName} ({item.customerPhone})
                      </p>
                      <p className="text-[11px] text-slate-500 truncate" title={item.deliveryAddress}>
                        {item.deliveryAddress}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top whitespace-nowrap">
                      <span
                        className={`inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                          item.orderStatus === 'delivered'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {item.orderStatus.replace(/_/g, ' ')}
                      </span>
                      <p className="text-[10px] text-slate-500 mt-0.5 uppercase">
                        {item.paymentMethod} • {item.paymentStatus}
                      </p>
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <p className="font-bold text-slate-900">₹{item.orderTotal.toFixed(2)}</p>
                      <p className="text-[10px] text-slate-400">Fee: ₹{item.deliveryFeeCharged}</p>
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      <span className="inline-flex items-center gap-0.5 font-black text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl">
                        <IndianRupee className="w-3 h-3" />
                        <span>{item.estimatedPayout.toFixed(2)}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. Delivery Partner Overall Report Drawer (with Photo, Ranking, KYC & Printable Statement) */}
      <RightSideDrawer
        isOpen={Boolean(selectedOverallReport)}
        onClose={() => setOverallReportPartnerId(null)}
        title={selectedOverallReport ? `Overall Report — ${selectedOverallReport.partner.name}` : 'Partner Report'}
        subtitle={
          selectedOverallReport
            ? `Rank #${selectedOverallReport.rank} • Mobile: ${selectedOverallReport.partner.phone}`
            : undefined
        }
        maxWidthClass="max-w-2xl"
      >
        {selectedOverallReport && (
          <div className="space-y-5">
            {/* Profile Photo + KYC Card */}
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <PartnerAvatar partner={selectedOverallReport.partner} size="lg" />
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-lg font-black text-slate-900">{selectedOverallReport.partner.name}</h4>
                    <span className="text-xs font-black bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full">
                      Rank #{selectedOverallReport.rank}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">
                    📞 {selectedOverallReport.partner.phone}
                    {selectedOverallReport.partner.vehicleNumber
                      ? ` • 🛵 ${selectedOverallReport.partner.vehicleNumber}`
                      : ''}
                  </p>
                  <p className="text-[11px] font-mono text-slate-600">
                    Aadhar: {selectedOverallReport.partner.aadharNumber} • PAN: {selectedOverallReport.partner.panNumber}
                  </p>
                  <div className="flex items-center gap-2 pt-1 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
                      <ShieldCheck className="w-3 h-3" />
                      <span>{selectedOverallReport.partner.verificationStatus.toUpperCase()}</span>
                    </span>
                    {selectedOverallReport.partner.aadharImage && (
                      <button
                        type="button"
                        onClick={() =>
                          onViewDoc(
                            'Aadhar Card',
                            selectedOverallReport.partner.name,
                            selectedOverallReport.partner.aadharNumber,
                            selectedOverallReport.partner.aadharImage
                          )
                        }
                        className="text-[11px] font-bold text-blue-700 hover:underline inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Aadhar Photo</span>
                      </button>
                    )}
                    {selectedOverallReport.partner.panImage && (
                      <button
                        type="button"
                        onClick={() =>
                          onViewDoc(
                            'PAN Card',
                            selectedOverallReport.partner.name,
                            selectedOverallReport.partner.panNumber,
                            selectedOverallReport.partner.panImage
                          )
                        }
                        className="text-[11px] font-bold text-blue-700 hover:underline inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        <span>PAN Photo</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handlePrintOverallReport(selectedOverallReport)}
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs inline-flex items-center gap-1.5 shrink-0 shadow"
              >
                <Printer className="w-4 h-4" />
                <span>Print Report</span>
              </button>
            </div>

            {/* Financials & Payout Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white border border-slate-200 rounded-2xl p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">Delivered</p>
                <p className="text-xl font-black text-slate-900">{selectedOverallReport.totalDeliveredCount}</p>
                <p className="text-[10px] text-slate-500">Rate ₹{selectedOverallReport.payoutRate}/order</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">Gross Earned</p>
                <p className="text-xl font-black text-slate-900">
                  ₹{selectedOverallReport.totalEarnedAmount.toFixed(0)}
                </p>
                <p className="text-[10px] text-slate-500">Lifetime payout</p>
              </div>
              <div className="bg-white border border-slate-200 rounded-2xl p-3">
                <p className="text-[10px] font-bold uppercase text-slate-400">Already Paid</p>
                <p className="text-xl font-black text-blue-700">
                  ₹{selectedOverallReport.settledAmount.toFixed(0)}
                </p>
                <p className="text-[10px] text-slate-500">Settled to rider</p>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
                <p className="text-[10px] font-bold uppercase text-emerald-700">Amount To Pay</p>
                <p className="text-xl font-black text-emerald-900">
                  ₹{selectedOverallReport.balancePayable.toFixed(0)}
                </p>
                <p className="text-[10px] text-emerald-700">COD: ₹{selectedOverallReport.codCollectedAmount}</p>
              </div>
            </div>

            {selectedOverallReport.balancePayable > 0 && (
              <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-3">
                <div className="flex items-center gap-2 text-xs text-emerald-900 font-bold">
                  <UserCheck className="w-4 h-4 text-emerald-600" />
                  <span>
                    Net payable balance: <strong>₹{selectedOverallReport.balancePayable.toFixed(2)}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSettleBalance(selectedOverallReport)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark Paid &amp; Settle</span>
                </button>
              </div>
            )}

            {/* Complete Deliveries List */}
            <div className="space-y-2">
              <h5 className="text-xs font-black uppercase text-slate-500">
                Completed Deliveries History ({selectedOverallReport.allDeliveredOrders.length})
              </h5>
              {selectedOverallReport.allDeliveredOrders.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-2xl border border-slate-200">
                  No completed deliveries recorded for this partner yet.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-2xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="py-2.5 px-3">Date &amp; Order</th>
                        <th className="py-2.5 px-3">Customer</th>
                        <th className="py-2.5 px-3 text-right">Order Cost</th>
                        <th className="py-2.5 px-3 text-right">Est. Payout</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedOverallReport.allDeliveredOrders.map((ord) => (
                        <tr key={ord.orderId}>
                          <td className="py-2.5 px-3">
                            <span className="font-mono font-bold text-slate-900">{ord.orderId}</span>
                            <p className="text-[10px] text-slate-400">{ord.dateKey}</p>
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-slate-800">{ord.customerName}</p>
                            <p className="text-[10px] text-slate-400 uppercase">{ord.paymentMethod}</p>
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold">₹{ord.orderTotal}</td>
                          <td className="py-2.5 px-3 text-right font-black text-emerald-700">
                            ₹{ord.estimatedPayout.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </RightSideDrawer>
    </div>
  );
};
