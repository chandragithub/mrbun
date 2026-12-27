import React, { useEffect, useState } from 'react';
import {
  Bike,
  Phone,
  Mail,
  ShieldCheck,
  Clock,
  XCircle,
  Plus,
  Trash2,
  Eye,
  MapPin,
  Share2,
  Copy,
  Check,
  Navigation,
  Upload,
  FileText,
  X,
  RefreshCw,
  BarChart3,
  Camera,
  Edit3,
} from 'lucide-react';
import { DeliveryPartner, Order } from '../types';
import { dbService } from '../services/db';
import { useSettings } from '../context/SettingsContext';
import { useDialog } from '../context/DialogContext';
import { compressImageFile } from '../utils/imageCompression';
import {
  buildGoogleMapsNavigationUrl,
  buildOrderDispatchShareText,
} from '../utils/gpsLocation';
import { RightSideDrawer } from './RightSideDrawer';
import { AdminDeliveryPartnerReportSection } from './AdminDeliveryPartnerReportSection';
import {
  openWhatsAppOrderDispatch,
  rankVerifiedPartners,
} from '../utils/deliveryDispatch';

interface AdminDeliveryPartnersTabProps {
  orders?: Order[];
  onRefreshOrders?: () => void;
}

export const AdminDeliveryPartnersTab: React.FC<AdminDeliveryPartnersTabProps> = ({
  orders = [],
  onRefreshOrders,
}) => {
  const { settings } = useSettings();
  const { showAlert, showConfirm } = useDialog();

  const [partners, setPartners] = useState<DeliveryPartner[]>([]);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'dispatch' | 'reports'>('dispatch');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('all');
  const [toast, setToast] = useState<string | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [assigningOrderId, setAssigningOrderId] = useState<string | null>(null);

  // Add / Edit Partner Drawer
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({
    id: undefined as string | undefined,
    name: '',
    phone: '',
    email: '',
    password: '',
    aadharNumber: '',
    panNumber: '',
    vehicleNumber: '',
    payoutPerDelivery: '35',
    photoImage: '',
    aadharImage: '',
    panImage: '',
    verificationStatus: 'verified' as 'verified' | 'pending',
  });

  // Document Preview Modal
  const [docPreview, setDocPreview] = useState<{
    title: string;
    partnerName: string;
    docNumber: string;
    src: string;
  } | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);

  const flash = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadPartners = async () => {
    setLoading(true);
    try {
      const list = await dbService.getDeliveryPartners();
      setPartners(list);
    } catch (err) {
      console.error('Failed to load delivery partners:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPartners();
  }, []);

  useEffect(() => {
    if (!docPreview) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (docPreview.src.startsWith('blob:')) URL.revokeObjectURL(docPreview.src);
        setDocPreview(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [docPreview]);

  const handleOpenDoc = async (title: string, partnerName: string, docNumber: string, rawUrl?: string) => {
    if (!rawUrl) {
      await showAlert(`No ${title} photo uploaded for ${partnerName}.`);
      return;
    }
    setLoadingDoc(true);
    try {
      const resolvedSrc = await dbService.fetchAuthorizedImageBlobUrl(rawUrl);
      setDocPreview({ title, partnerName, docNumber, src: resolvedSrc });
    } catch (err: any) {
      await showAlert(err?.message || `Unable to load ${title} photo.`);
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleUploadDoc = async (field: 'photoImage' | 'aadharImage' | 'panImage', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, {
        maxDim: field === 'photoImage' ? 600 : 900,
        quality: 0.75,
      });
      setForm((prev) => ({ ...prev, [field]: compressed }));
      flash(
        field === 'photoImage'
          ? 'Profile photo ready.'
          : `${field === 'aadharImage' ? 'Aadhar' : 'PAN'} photo ready.`
      );
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to read document image.');
    }
  };

  const handleOpenAddDrawer = () => {
    setForm({
      id: undefined,
      name: '',
      phone: '',
      email: '',
      password: '',
      aadharNumber: '',
      panNumber: '',
      vehicleNumber: '',
      payoutPerDelivery: '35',
      photoImage: '',
      aadharImage: '',
      panImage: '',
      verificationStatus: 'verified',
    });
    setIsAddOpen(true);
  };

  const handleEditPartner = (partner: DeliveryPartner) => {
    setForm({
      id: partner.id,
      name: partner.name,
      phone: partner.phone,
      email: partner.email || '',
      password: '',
      aadharNumber: partner.aadharNumber,
      panNumber: partner.panNumber,
      vehicleNumber: partner.vehicleNumber || '',
      payoutPerDelivery: String(partner.payoutPerDelivery || 35),
      photoImage: '',
      aadharImage: '',
      panImage: '',
      verificationStatus: partner.verificationStatus === 'pending' ? 'pending' : 'verified',
    });
    setIsAddOpen(true);
  };

  const handleSavePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = form.phone.replace(/\D/g, '').slice(-10);
    const cleanAadhar = form.aadharNumber.replace(/\D/g, '');
    const cleanPan = form.panNumber.trim().toUpperCase();

    if (!form.name.trim() || cleanPhone.length !== 10) {
      await showAlert('Please enter partner name and a valid 10-digit mobile number.');
      return;
    }
    if (!/^\d{12}$/.test(cleanAadhar)) {
      await showAlert('Please enter a valid 12-digit Aadhar Card number.');
      return;
    }
    if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(cleanPan)) {
      await showAlert('Please enter a valid 10-character PAN Card number (e.g. ABCDE1234F).');
      return;
    }

    setIsSaving(true);
    try {
      const rateVal = Number(form.payoutPerDelivery);
      await dbService.saveDeliveryPartnerAdmin({
        ...(form.id ? { id: form.id } : {}),
        name: form.name.trim(),
        phone: cleanPhone,
        email: form.email.trim(),
        password: form.password.trim() || 'mrbun123',
        aadharNumber: cleanAadhar,
        panNumber: cleanPan,
        vehicleNumber: form.vehicleNumber.trim().toUpperCase(),
        payoutPerDelivery: Number.isFinite(rateVal) && rateVal > 0 ? rateVal : 35,
        photoImage: form.photoImage,
        aadharImage: form.aadharImage,
        panImage: form.panImage,
        verificationStatus: form.verificationStatus,
      });
      setIsAddOpen(false);
      await loadPartners();
      flash(`Delivery partner "${form.name.trim()}" saved!`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to save delivery partner.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleVerify = async (partner: DeliveryPartner, nextStatus: 'verified' | 'rejected') => {
    let notes = '';
    if (nextStatus === 'rejected') {
      const ok = await showConfirm({
        title: 'Reject Delivery Partner KYC',
        message: `Reject Aadhar & PAN KYC for ${partner.name} (${partner.phone})?`,
        confirmText: 'Reject KYC',
        variant: 'danger',
      });
      if (!ok) return;
      notes = 'Document details did not pass admin verification.';
    } else {
      const ok = await showConfirm({
        title: 'Verify & Approve Partner',
        message: `Confirm Aadhar (${partner.aadharNumber}) & PAN (${partner.panNumber}) for ${partner.name}? Once verified, they can sign in to the Delivery Portal and receive orders.`,
        confirmText: 'Verify & Approve',
      });
      if (!ok) return;
    }

    try {
      await dbService.verifyDeliveryPartner(partner.id, nextStatus, notes);
      await loadPartners();
      flash(
        nextStatus === 'verified'
          ? `✅ ${partner.name} verified and ready for order assignment!`
          : `✕ ${partner.name} KYC rejected.`
      );
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to update verification status.');
    }
  };

  const handleDelete = async (partner: DeliveryPartner) => {
    const ok = await showConfirm({
      title: 'Delete Delivery Partner',
      message: `Remove delivery partner "${partner.name}" (${partner.phone})?`,
      confirmText: 'Delete',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await dbService.deleteDeliveryPartner(partner.id);
      await loadPartners();
      flash(`Removed ${partner.name}.`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to delete delivery partner.');
    }
  };

  const handleAssignPartner = async (orderId: string, partnerId: string) => {
    setAssigningOrderId(orderId);
    try {
      await dbService.assignOrderPartner(orderId, partnerId, true);
      if (onRefreshOrders) onRefreshOrders();
      flash(partnerId ? `🛵 Order #${orderId} assigned & marked Out for Delivery!` : `Order #${orderId} unassigned.`);
    } catch (err: any) {
      await showAlert(err?.message || 'Failed to assign delivery partner.');
    } finally {
      setAssigningOrderId(null);
    }
  };

  const handleCopyDispatch = async (order: Order) => {
    const text = buildOrderDispatchShareText(order, settings.brandName);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOrderId(order.id);
      setTimeout(() => setCopiedOrderId((prev) => (prev === order.id ? null : prev)), 2000);
      flash(`📋 Order #${order.id} & Google Maps link copied!`);
    } catch {
      await showAlert(text);
    }
  };

  const handleShareWhatsApp = (order: Order, partnerPhone?: string) => {
    openWhatsAppOrderDispatch(order, partnerPhone, settings.brandName);
  };

  const rankedVerifiedPartners = rankVerifiedPartners(partners, orders);
  const verifiedPartners = rankedVerifiedPartners;
  const bestAutoPartner = rankedVerifiedPartners.find((p) => p.isRecommended) || null;
  const pendingCount = partners.filter((p) => p.verificationStatus === 'pending').length;
  const activeDeliveryOrders = orders.filter(
    (o) =>
      o.deliveryType !== 'pickup' &&
      o.orderStatus !== 'delivered' &&
      o.orderStatus !== 'cancelled'
  );

  const filteredPartners = partners.filter((p) =>
    statusFilter === 'all' ? true : p.verificationStatus === statusFilter
  );

  return (
    <div className="p-4 sm:p-6 space-y-6">
      {toast && (
        <div className="bg-slate-900 text-amber-300 text-xs font-bold px-4 py-3 rounded-2xl shadow-lg flex items-center justify-between">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast(null)} className="text-slate-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-black text-slate-900 font-display flex items-center gap-2">
            <Bike className="w-5 h-5 text-amber-600" />
            <span>Delivery Partners, KYC Verification &amp; Live Dispatch</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify Aadhar &amp; PAN documents, view partner contact details, assign active orders, and share Google Maps live delivery routes.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadPartners}
            className="bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-1.5 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <a
            href="/delivery"
            target="_blank"
            rel="noopener noreferrer"
            className="bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-1.5 transition"
          >
            <Navigation className="w-3.5 h-3.5" />
            <span>Partner Portal (/delivery)</span>
          </a>
          <button
            type="button"
            onClick={handleOpenAddDrawer}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-4 py-2.5 rounded-xl text-xs shadow flex items-center gap-1.5 transition"
          >
            <Plus className="w-4 h-4" />
            <span>Add Delivery Partner</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-slate-500 uppercase">Total Partners</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{partners.length}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Registered riders</p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-amber-800 uppercase">Pending Aadhar / PAN</p>
          <p className="text-2xl font-black text-amber-950 mt-1">{pendingCount}</p>
          <p className="text-[11px] text-amber-700 mt-0.5">Awaiting admin review</p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-emerald-800 uppercase">Verified Riders</p>
          <p className="text-2xl font-black text-emerald-950 mt-1">{verifiedPartners.length}</p>
          <p className="text-[11px] text-emerald-700 mt-0.5">Ready for dispatch</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4">
          <p className="text-[11px] font-bold text-blue-800 uppercase">Active Delivery Orders</p>
          <p className="text-2xl font-black text-blue-950 mt-1">{activeDeliveryOrders.length}</p>
          <p className="text-[11px] text-blue-700 mt-0.5">Need rider / live map</p>
        </div>
      </div>

      {/* Sub-navigation: Dispatch/KYC vs Reports & Payouts */}
      <div className="flex flex-wrap gap-2 bg-slate-100 p-1.5 rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => setSubTab('dispatch')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition ${
            subTab === 'dispatch'
              ? 'bg-slate-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Bike className="w-3.5 h-3.5" />
          <span>Live Dispatch &amp; KYC ({partners.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('reports')}
          className={`px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition ${
            subTab === 'reports'
              ? 'bg-amber-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Partner Report, Ranking &amp; Payouts</span>
        </button>
      </div>

      {subTab === 'reports' ? (
        <AdminDeliveryPartnerReportSection
          partners={partners}
          orders={orders}
          onRefreshPartners={loadPartners}
          onViewDoc={handleOpenDoc}
          onFlash={flash}
        />
      ) : (
        <>

      {/* Live Order Assignment & Google Maps Dispatch Board */}
      <div className="bg-slate-50/80 border border-slate-200 rounded-3xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-red-600" />
              <span>Assign Orders &amp; Share Live Google Maps Location</span>
            </h3>
            <p className="text-[11px] text-slate-500">
              Assign a verified delivery partner or share order details with the customer&apos;s live Google Maps route directly on WhatsApp.
            </p>
          </div>
        </div>

        {activeDeliveryOrders.length === 0 ? (
          <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-500 border border-slate-200">
            No active delivery orders waiting right now.
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeDeliveryOrders.map((ord) => {
              const mapUrl = buildGoogleMapsNavigationUrl(
                ord.deliveryAddress,
                ord.deliveryLat,
                ord.deliveryLng
              );
              return (
                <div
                  key={ord.id}
                  className="bg-white rounded-2xl border border-slate-200 p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-[11px] font-bold bg-slate-900 text-white px-2 py-0.5 rounded-lg">
                        {ord.id}
                      </span>
                      <span className="text-sm font-bold text-slate-900">{ord.customerName}</span>
                      <a
                        href={`tel:${ord.customerPhone}`}
                        className="text-xs font-bold text-amber-700 hover:underline flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3" />
                        <span>{ord.customerPhone}</span>
                      </a>
                      <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-900">
                        ₹{ord.totalAmount} • {ord.paymentMethod.toUpperCase()}
                      </span>
                      {ord.deliveryLat && ord.deliveryLng && (
                        <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                          📍 Live GPS Pinned
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 break-words">
                      <strong>Address:</strong> {ord.deliveryAddress}
                    </p>
                    {ord.assignedPartnerName && (
                      <p className="text-[11px] font-bold text-blue-700">
                        🛵 Assigned to: {ord.assignedPartnerName} ({ord.assignedPartnerPhone})
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!ord.assignedPartnerId && bestAutoPartner && (
                      <button
                        type="button"
                        disabled={assigningOrderId === ord.id}
                        onClick={() => handleAssignPartner(ord.id, bestAutoPartner.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[11px] font-extrabold bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 transition disabled:opacity-60"
                        title={`Least-loaded online rider: ${bestAutoPartner.name} (${bestAutoPartner.activeOrderCount} active)`}
                      >
                        <span>★ Auto-Assign {bestAutoPartner.name.split(' ')[0]}</span>
                      </button>
                    )}

                    <select
                      value={ord.assignedPartnerId || ''}
                      disabled={assigningOrderId === ord.id}
                      onChange={(e) => handleAssignPartner(ord.id, e.target.value)}
                      className="text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-white min-w-[210px]"
                    >
                      <option value="">-- Assign Verified Rider --</option>
                      {rankedVerifiedPartners.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.isRecommended ? '★ ' : ''}{p.name} ({p.phone}) • {p.activeOrderCount} active{p.isAvailable ? ' • Online' : ' • Offline'}
                        </option>
                      ))}
                    </select>

                    <a
                      href={mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 transition"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Google Map</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => handleShareWhatsApp(ord)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition shadow-xs"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Share on WhatsApp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyDispatch(ord)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                      title="Copy order details & Google Maps link"
                    >
                      {copiedOrderId === ord.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delivery Partners Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: `All Partners (${partners.length})` },
            { id: 'pending', label: `Pending KYC (${pendingCount})` },
            { id: 'verified', label: `Verified (${verifiedPartners.length})` },
            { id: 'rejected', label: `Rejected (${partners.filter((p) => p.verificationStatus === 'rejected').length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as any)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                statusFilter === tab.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-amber-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Delivery Partners Contact & KYC Directory */}
      {loading && partners.length === 0 ? (
        <div className="text-center py-10 text-xs text-slate-500">Loading delivery partners from database...</div>
      ) : filteredPartners.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-3xl p-10 text-center space-y-2">
          <Bike className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-sm font-bold text-slate-800">No delivery partners found</p>
          <p className="text-xs text-slate-500">
            Delivery partners can register with Aadhar, PAN &amp; OTP verification at <strong>/delivery</strong>, or you can add one above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPartners.map((p) => (
            <div
              key={p.id}
              className={`bg-white rounded-3xl p-5 border shadow-xs space-y-4 ${
                p.verificationStatus === 'pending'
                  ? 'border-amber-300 ring-2 ring-amber-400/20'
                  : p.verificationStatus === 'verified'
                  ? 'border-emerald-200'
                  : 'border-red-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {p.photoImage ? (
                    <img
                      src={p.photoImage}
                      alt={p.name}
                      className="w-12 h-12 rounded-2xl object-cover border border-slate-200 shadow-xs shrink-0 bg-slate-100"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                      {p.name
                        .split(/\s+/)
                        .filter(Boolean)
                        .slice(0, 2)
                        .map((x) => x[0]?.toUpperCase() || '')
                        .join('') || 'DP'}
                    </div>
                  )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="text-base font-black text-slate-900">{p.name}</h4>
                    <span
                      className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                        p.verificationStatus === 'verified'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.verificationStatus === 'rejected'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-amber-100 text-amber-800 animate-pulse'
                      }`}
                    >
                      {p.verificationStatus === 'verified'
                        ? '✓ KYC Verified'
                        : p.verificationStatus === 'rejected'
                        ? '✕ Rejected'
                        : '⏳ Pending KYC'}
                    </span>
                    {p.verificationStatus === 'verified' && (
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          p.isAvailable
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {p.isAvailable ? '● On Duty' : '○ Offline'}
                      </span>
                    )}
                  </div>

                  {/* Contact Details */}
                  <div className="mt-2 space-y-1 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-3">
                      <a
                        href={`tel:${p.phone}`}
                        className="font-bold text-amber-700 hover:underline flex items-center gap-1"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>{p.phone}</span>
                      </a>
                      <a
                        href={`https://wa.me/91${p.phone.replace(/\D/g, '').slice(-10)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded-lg border border-emerald-200"
                      >
                        WhatsApp Rider
                      </a>
                      {p.phoneVerified && (
                        <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-0.5">
                          <ShieldCheck className="w-3 h-3" />
                          Phone Auth OK
                        </span>
                      )}
                    </div>
                    {p.email && (
                      <p className="flex items-center gap-1 text-[11px] text-slate-500">
                        <Mail className="w-3 h-3" />
                        <span>{p.email}</span>
                      </p>
                    )}
                    {p.vehicleNumber && (
                      <p className="text-[11px] font-semibold text-slate-700">
                        🛵 Vehicle: <span className="font-mono font-bold">{p.vehicleNumber}</span> • Payout:{' '}
                        <span className="font-bold text-emerald-700">₹{p.payoutPerDelivery || 35}/delivery</span>
                      </p>
                    )}
                  </div>
                </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleEditPartner(p)}
                    className="p-2 text-slate-600 hover:bg-slate-100 rounded-xl transition"
                    title="Edit partner & photo"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p)}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-xl transition"
                    title="Delete partner"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Aadhar & PAN Card Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 p-3 rounded-2xl border border-slate-200/80 text-xs">
                <div className="space-y-1">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">Aadhar Card Number</p>
                  <p className="font-mono font-black text-slate-900 tracking-wider">{p.aadharNumber}</p>
                  {p.aadharImage ? (
                    <button
                      type="button"
                      disabled={loadingDoc}
                      onClick={() => handleOpenDoc('Aadhar Card', p.name, p.aadharNumber, p.aadharImage)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
                    >
                      <Eye className="w-3 h-3" />
                      <span>View Aadhar Photo</span>
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-400">No Aadhar photo</span>
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-[10px] font-extrabold uppercase text-slate-400">PAN Card Number</p>
                  <p className="font-mono font-black text-slate-900 tracking-wider">{p.panNumber}</p>
                  {p.panImage ? (
                    <button
                      type="button"
                      disabled={loadingDoc}
                      onClick={() => handleOpenDoc('PAN Card', p.name, p.panNumber, p.panImage)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
                    >
                      <Eye className="w-3 h-3" />
                      <span>View PAN Photo</span>
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-400">No PAN photo</span>
                  )}
                </div>
              </div>

              {p.verificationNotes && (
                <p className="text-[11px] text-red-700 bg-red-50 px-3 py-1.5 rounded-xl border border-red-100">
                  Note: {p.verificationNotes}
                </p>
              )}

              {/* Verification Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  {p.verificationStatus !== 'verified' && (
                    <button
                      type="button"
                      onClick={() => handleVerify(p, 'verified')}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5 transition shadow-xs"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Verify &amp; Approve KYC</span>
                    </button>
                  )}
                  {p.verificationStatus !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => handleVerify(p, 'rejected')}
                      className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1 transition"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>Reject</span>
                    </button>
                  )}
                </div>
                {p.verifiedAt && (
                  <span className="text-[10px] text-slate-400">
                    Verified by {p.verifiedBy || 'Admin'}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
        </>
      )}

      {/* Add / Edit Delivery Partner Drawer */}
      <RightSideDrawer
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        title={form.id ? 'Edit Delivery Partner' : 'Add Delivery Partner'}
        subtitle="Onboard or update rider profile photo, payout rate, and KYC credentials."
        icon={
          <div className="w-9 h-9 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <Bike className="w-4 h-4" />
          </div>
        }
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSavePartner} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="e.g. Suresh Kumar"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mobile Phone *</label>
                  <input
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
                    placeholder="10-digit mobile"
                    className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Aadhar Number (12 digits) *</label>
                  <input
                    type="text"
                    required
                    value={form.aadharNumber}
                    onChange={(e) => setForm((p) => ({ ...p, aadharNumber: e.target.value.replace(/\D/g, '').slice(0, 12) }))}
                    placeholder="123456789012"
                    className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">PAN Number *</label>
                  <input
                    type="text"
                    required
                    value={form.panNumber}
                    onChange={(e) => setForm((p) => ({ ...p, panNumber: e.target.value.toUpperCase().slice(0, 10) }))}
                    placeholder="ABCDE1234F"
                    className="w-full text-xs font-mono uppercase px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Vehicle Number</label>
                  <input
                    type="text"
                    value={form.vehicleNumber}
                    onChange={(e) => setForm((p) => ({ ...p, vehicleNumber: e.target.value.toUpperCase() }))}
                    placeholder="AN-01-X-1234"
                    className="w-full text-xs font-mono uppercase px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Portal Login Password</label>
                  <input
                    type="text"
                    value={form.password}
                    onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                    placeholder={form.id ? 'Leave blank to keep unchanged' : 'Default: mrbun123'}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payout Rate Per Delivery (₹)</label>
                  <input
                    type="number"
                    min={1}
                    value={form.payoutPerDelivery}
                    onChange={(e) => setForm((p) => ({ ...p, payoutPerDelivery: e.target.value }))}
                    placeholder="35"
                    className="w-full text-xs font-mono px-3.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-amber-300 bg-amber-50/60 hover:bg-amber-100/70 text-xs font-bold text-amber-950 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-amber-700" />
                  <span>{form.photoImage ? '✓ Rider Photo Ready' : 'Upload Rider Photo'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadDoc('photoImage', e)} className="hidden" />
                </label>
                <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-amber-50 text-xs font-bold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{form.aadharImage ? '✓ Aadhar Attached' : 'Aadhar Photo'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadDoc('aadharImage', e)} className="hidden" />
                </label>
                <label className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 hover:bg-amber-50 text-xs font-bold text-slate-700 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{form.panImage ? '✓ PAN Attached' : 'PAN Photo'}</span>
                  <input type="file" accept="image/*" onChange={(e) => handleUploadDoc('panImage', e)} className="hidden" />
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold px-5 py-2.5 rounded-xl text-xs shadow disabled:opacity-60"
                >
                  {isSaving ? 'Saving...' : 'Save Delivery Partner'}
                </button>
              </div>
        </form>
      </RightSideDrawer>

      {/* KYC Document Image Preview Modal */}
      {docPreview && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => {
            if (docPreview.src.startsWith('blob:')) URL.revokeObjectURL(docPreview.src);
            setDocPreview(null);
          }}
        >
          <div
            className="bg-white max-w-xl w-full rounded-3xl p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div>
                <h4 className="text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600" />
                  <span>
                    {docPreview.title} — {docPreview.partnerName}
                  </span>
                </h4>
                <p className="text-xs font-mono font-bold text-slate-500 mt-0.5">{docPreview.docNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (docPreview.src.startsWith('blob:')) URL.revokeObjectURL(docPreview.src);
                  setDocPreview(null);
                }}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={docPreview.src}
              alt={docPreview.title}
              className="w-full max-h-[70vh] object-contain rounded-2xl bg-slate-100 border border-slate-200"
            />
          </div>
        </div>
      )}
    </div>
  );
};
