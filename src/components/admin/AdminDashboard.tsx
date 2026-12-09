'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Banknote,
  BarChart3,
  BellOff,
  BellRing,
  Calendar,
  CalendarClock,
  CalendarOff,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Droplets,
  Eye,
  ImagePlus,
  LayoutGrid,
  ListChecks,
  Loader2,
  LogOut,
  Megaphone,
  MessageSquareText,
  MonitorPlay,
  Package,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  Tag,
  Trash2,
  UserCog,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  getAdminSessionInfo,
  signOutOwner,
  subscribeAdminAuth,
} from '@/lib/admin-auth';
import {
  addBookingInspectionPhoto,
  getAdminShopSettings,
  getBookingsByDate,
  getDataMode,
  getPublicShopSettings,
  isSupabaseSchemaReady,
  listClosedDates,
  listShopStaff,
  removeBookingInspectionPhoto,
  rescheduleBooking,
  subscribeBookingsRealtime,
  updateBookingDetails,
  updateBookingExtraItems,
  updateBookingPaymentStatus,
  updateBookingStatus,
} from '@/lib/client-store';
import {
  getWebNotificationPermission,
  isWebNotificationEnabled,
  requestWebNotificationPermission,
  sendWebNotification,
  setWebNotificationEnabled,
  subscribeWebPush,
  unsubscribeWebPush,
} from '@/lib/notifications';
import { verifyPaymentSlip } from '@/lib/slip-verify';
import { uploadMediaImage } from '@/lib/storage';
import {
  adjustInventoryStock,
  listInventoryItems,
  listWashPasses,
  useWashPassCredit,
} from '@/lib/ops-store';
import {
  THAI_WEEKDAYS_FULL,
  addDays,
  formatCurrency,
  formatPhoneDisplay,
  formatThaiDate,
  generateTimeSlots,
  getTodayBangkok,
  getWeekdayIndex,
  normalizePhone,
} from '@/lib/date-utils';
import { downloadBookingReceiptPng } from '@/lib/receipt-image';
import { getSupabaseSqlEditorUrl } from '@/lib/supabase';
import {
  BOOKING_STATUS_META,
  CAR_TYPE_LABELS,
  PAYMENT_STATUS_META,
  type AdminBookingsSummary,
  type AdminSessionInfo,
  type Booking,
  type BookingStatus,
  type ClosedDate,
  type InventoryItem,
  type PaymentMethod,
  type PaymentStatus,
  type ShopStaff,
  type WashPass,
} from '@/types/booking';
import { useShop } from '../ShopProvider';
import { ThaiCalendar } from '../booking/ThaiCalendar';
import { AnalyticsManager } from './AnalyticsManager';
import { AnnouncementManager } from './AnnouncementManager';
import { AuditLogManager } from './AuditLogManager';
import { GalleryManager } from './GalleryManager';
import { MembersManager } from './MembersManager';
import { OwnerEmailLogin } from './OwnerEmailLogin';
import { PromoManager } from './PromoManager';
import { ServiceManager } from './ServiceManager';
import { ShopSettingsManager, type SettingsSectionId } from './ShopSettingsManager';
import { StaffReviewsManager } from './StaffReviewsManager';
import { WalkInBookingModal } from './WalkInBookingModal';
import { WashPassInventoryManager } from './WashPassInventoryManager';

type AdminTab =
  | 'bookings'
  | 'analytics'
  | 'services'
  | 'hub'
  | 'promos'
  | 'staff_reviews'
  | 'members'
  | 'passes_stock'
  | 'logs'
  | 'announcement'
  | 'gallery'
  | 'settings';
type StatusFilter = 'all' | BookingStatus;

const ADMIN_NOTE_PRESETS = [
  'กำลังเริ่มล้างรถให้ครับ',
  'อีกประมาณ 15 นาทีเสร็จครับ',
  'รถเสร็จเรียบร้อย จอดรอหน้าร้านครับ',
];

export function AdminDashboard() {
  const { shop: shopSettings, setShopLocal } = useShop();
  const dataMode = getDataMode();
  const sqlEditorUrl = useMemo(() => getSupabaseSqlEditorUrl(), []);

  const [authChecked, setAuthChecked] = useState(false);
  const [adminSession, setAdminSession] = useState<AdminSessionInfo | null>(null);
  const authenticated = Boolean(adminSession);
  const isOwner = adminSession?.role === 'owner';
  const [supabaseReady, setSupabaseReady] = useState(true);

  const [activeTab, setActiveTab] = useState<AdminTab>('bookings');
  const [bookingViewMode, setBookingViewMode] = useState<'list' | 'timeline'>('list');
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayBangkok());
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [adminNoteDrafts, setAdminNoteDrafts] = useState<Record<string, string>>({});
  const [staffDrafts, setStaffDrafts] = useState<Record<string, string>>({});
  const [rescheduleBookingId, setRescheduleBookingId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>(() => getTodayBangkok());
  const [rescheduleSlot, setRescheduleSlot] = useState<string>('');
  const [lastLiveSync, setLastLiveSync] = useState<string | null>(null);

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [summary, setSummary] = useState<AdminBookingsSummary>({
    total: 0,
    pending: 0,
    washing: 0,
    completed: 0,
    cancelled: 0,
    estimatedRevenue: 0,
  });
  const [closedDates, setClosedDates] = useState<ClosedDate[]>([]);
  const [staffList, setStaffList] = useState<ShopStaff[]>([]);
  const [inventoryList, setInventoryList] = useState<InventoryItem[]>([]);
  const [washPasses, setWashPasses] = useState<WashPass[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [showWalkInModal, setShowWalkInModal] = useState(false);
  const [previewSlipBooking, setPreviewSlipBooking] = useState<Booking | null>(null);

  // On-site extra items & inspection photo drafts
  const [extraNameDrafts, setExtraNameDrafts] = useState<Record<string, string>>({});
  const [extraPriceDrafts, setExtraPriceDrafts] = useState<Record<string, string>>({});
  const [inspNoteDrafts, setInspNoteDrafts] = useState<Record<string, string>>({});
  const [uploadingInspKey, setUploadingInspKey] = useState<string | null>(null);
  const [verifyingSlipId, setVerifyingSlipId] = useState<string | null>(null);

  // Web Notification state for Admin
  const [webNotifyOn, setWebNotifyOn] = useState(false);
  const knownBookingsRef = useRef<Map<string, string>>(new Map());
  const initializedNotifyRef = useRef(false);

  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('shop');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [expandedCardIds, setExpandedCardIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setWebNotifyOn(isWebNotificationEnabled());
  }, []);

  useEffect(() => {
    let active = true;
    void getAdminSessionInfo().then((info) => {
      if (!active) return;
      setAdminSession(info);
      setAuthChecked(true);
    });

    const unsub = subscribeAdminAuth((info) => {
      setAdminSession(info);
      setAuthChecked(true);
    });

    void isSupabaseSchemaReady().then((ready) => {
      if (active) setSupabaseReady(ready);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const fetchBookings = useCallback(async (dateStr: string, triggerWebAlerts = false) => {
    setLoadingBookings(true);
    setErrorMsg(null);
    try {
      const result = await getBookingsByDate(dateStr);
      if (triggerWebAlerts && initializedNotifyRef.current) {
        for (const b of result.bookings) {
          const prevSig = knownBookingsRef.current.get(b.id);
          const nextSig = `${b.status}|${b.payment_status ?? 'unpaid'}`;
          if (!prevSig) {
            void sendWebNotification({
              title: `🚗 คิวใหม่เข้ามา! (${b.booking_code})`,
              body: `${b.customer_name} • ${b.service_name} รอบ ${b.time_slot} น. (฿${formatCurrency(b.total_price)})`,
              tag: `admin-new-${b.id}`,
              url: '/admin/',
              tone: 'alert',
            });
          } else if (prevSig !== nextSig && b.payment_status === 'slip_uploaded') {
            void sendWebNotification({
              title: `💳 ลูกค้าแนบสลิปแล้ว (${b.booking_code})`,
              body: `${b.customer_name} แนบสลิปยอด ฿${formatCurrency(b.total_price)} รอตรวจสอบ`,
              tag: `admin-slip-${b.id}`,
              url: '/admin/',
              tone: 'alert',
            });
          }
        }
      }
      const nextMap = new Map<string, string>();
      for (const b of result.bookings) {
        nextMap.set(b.id, `${b.status}|${b.payment_status ?? 'unpaid'}`);
      }
      knownBookingsRef.current = nextMap;
      initializedNotifyRef.current = true;

      setBookings(result.bookings);
      setSummary(result.summary);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดคิว');
    } finally {
      setLoadingBookings(false);
    }
  }, []);

  const fetchMetaSettings = useCallback(async () => {
    try {
      const [settings, closedList, staffData, invData, passData] = await Promise.all([
        getPublicShopSettings(),
        listClosedDates(),
        listShopStaff().catch(() => [] as ShopStaff[]),
        listInventoryItems().catch(() => [] as InventoryItem[]),
        listWashPasses().catch(() => [] as WashPass[]),
      ]);
      setShopLocal(settings);
      setClosedDates(closedList);
      setStaffList(staffData);
      setInventoryList(invData);
      setWashPasses(passData);
    } catch {
      // Ignore silent sync error
    }
  }, [setShopLocal]);

  useEffect(() => {
    if (authenticated) {
      void fetchBookings(selectedDate);
      void fetchMetaSettings();
    }
  }, [authenticated, selectedDate, fetchBookings, fetchMetaSettings]);

  useEffect(() => {
    if (!authenticated) return;
    const unsubscribe = subscribeBookingsRealtime(() => {
      void fetchBookings(selectedDate, true);
      setLastLiveSync(
        new Date().toLocaleTimeString('th-TH', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        }),
      );
    });
    return () => unsubscribe();
  }, [authenticated, selectedDate, fetchBookings]);

  const handleStatusUpdate = async (bookingId: string, nextStatus: BookingStatus) => {
    setUpdatingBookingId(bookingId);
    setErrorMsg(null);
    setNoticeMsg(null);
    setConfirmCancelId(null);

    try {
      await updateBookingStatus(bookingId, nextStatus);
      setNoticeMsg(`อัปเดตสถานะเป็น "${BOOKING_STATUS_META[nextStatus].label}" เรียบร้อย`);
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleBayUpdate = async (bookingId: string, bayNumber: number | null) => {
    setUpdatingBookingId(bookingId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await updateBookingDetails(bookingId, { bay_number: bayNumber });
      setNoticeMsg(
        bayNumber ? `กำหนดเข้าช่องบริการที่ ${bayNumber} เรียบร้อย` : 'ยกเลิกการระบุช่องบริการแล้ว',
      );
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกช่องบริการไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleAdminNoteSave = async (bookingId: string, noteText: string) => {
    const cleaned = noteText.trim();
    setUpdatingBookingId(bookingId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await updateBookingDetails(bookingId, { admin_note: cleaned });
      setAdminNoteDrafts((prev) => ({ ...prev, [bookingId]: cleaned }));
      setNoticeMsg(
        cleaned
          ? `ส่งข้อความถึงลูกค้าแล้ว: "${cleaned}"`
          : 'ลบข้อความแจ้งลูกค้าเรียบร้อย',
      );
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ส่งข้อความถึงลูกค้าไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handlePaymentUpdate = async (
    bookingId: string,
    nextStatus: PaymentStatus,
    method?: PaymentMethod,
  ) => {
    setUpdatingBookingId(bookingId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await updateBookingPaymentStatus(bookingId, nextStatus, method);
      setPreviewSlipBooking(null);
      setNoticeMsg(
        nextStatus === 'paid'
          ? `บันทึกสถานะ "ชำระเงินแล้ว (${method === 'promptpay' ? 'PromptPay' : 'เงินสด'})" เรียบร้อย`
          : nextStatus === 'rejected'
            ? 'แจ้งปฏิเสธสลิปแล้ว (ลูกค้าสามารถแนบสลิปใหม่ได้ในหน้าเช็กสถานะ)'
            : 'อัปเดตสถานะการชำระเงินเรียบร้อย',
      );
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อัปเดตสถานะการชำระเงินไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleLogout = async () => {
    await signOutOwner();
    setAdminSession(null);
  };

  const handleStaffSave = async (bookingId: string, staffName: string) => {
    const cleaned = staffName.trim();
    setUpdatingBookingId(bookingId);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await updateBookingDetails(bookingId, { assigned_staff: cleaned });
      setStaffDrafts((prev) => ({ ...prev, [bookingId]: cleaned }));
      setNoticeMsg(cleaned ? `มอบหมายช่าง "${cleaned}" เรียบร้อย` : 'ล้างชื่อช่างเรียบร้อย');
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'บันทึกชื่อช่างไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleToggleWebNotify = async () => {
    if (webNotifyOn) {
      setWebNotificationEnabled(false);
      setWebNotifyOn(false);
      void unsubscribeWebPush();
      setNoticeMsg('ปิดการแจ้งเตือนผ่านเว็บชั่วคราวแล้ว');
      return;
    }
    const perm = getWebNotificationPermission();
    if (perm === 'unsupported') {
      setErrorMsg('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนผ่านเว็บ');
      return;
    }
    const result = perm === 'granted' ? 'granted' : await requestWebNotificationPermission();
    if (result === 'granted') {
      setWebNotificationEnabled(true);
      setWebNotifyOn(true);
      const pushRes = await subscribeWebPush({
        publicKey: shopSettings.web_push_public_key,
        role: isOwner ? 'owner' : 'staff',
      });
      setNoticeMsg(
        pushRes.subscribed
          ? 'เปิดแจ้งเตือนสำเร็จ (รองรับแจ้งเตือนแม้ปิดหน้าเว็บผ่าน Web Push ฟรี!)'
          : 'เปิดแจ้งเตือนคิวใหม่และสลิปโอนเงินผ่านเว็บเรียบร้อยแล้ว',
      );
      void sendWebNotification({
        title: `🔔 เปิดแจ้งเตือนสำเร็จ — ${shopSettings.shop_name}`,
        body: 'เมื่อมีคิวใหม่หรือลูกค้าแนบสลิป เว็บจะแจ้งเตือนพร้อมเสียงทันที',
        tag: 'admin-notify-test',
        url: '/admin/',
      });
    } else {
      setErrorMsg('เบราว์เซอร์บล็อกการแจ้งเตือน กรุณาอนุญาตการแจ้งเตือนในตั้งค่าเบราว์เซอร์');
    }
  };

  const handleRedeemWashPassForBooking = async (booking: Booking, pass: WashPass) => {
    setUpdatingBookingId(booking.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const updatedPass = await useWashPassCredit(pass, 1);
      await updateBookingPaymentStatus(booking.id, 'paid', 'cash');
      const remaining = updatedPass.total_credits - updatedPass.used_credits;
      setNoticeMsg(
        `ตัดสิทธิ์ "${pass.package_name}" 1 ครั้งให้คิว ${booking.booking_code} และมาร์คชำระแล้ว (คงเหลือ ${remaining}/${updatedPass.total_credits} ครั้ง)`,
      );
      await Promise.all([fetchBookings(selectedDate), fetchMetaSettings()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ตัดสิทธิ์แพ็กเกจเหมาไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleAddExtraItem = async (booking: Booking) => {
    const name = (extraNameDrafts[booking.id] ?? '').trim();
    const price = Math.round(Number(extraPriceDrafts[booking.id] ?? 0));
    if (!name || price <= 0) {
      setErrorMsg('กรุณากรอกชื่อรายการเสริมและราคาให้ถูกต้อง');
      return;
    }
    setUpdatingBookingId(booking.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const nextItems = [
        ...(booking.extra_items ?? []),
        { id: `ex-${Date.now()}`, name, price },
      ];
      await updateBookingExtraItems(booking, nextItems);
      setExtraNameDrafts((p) => ({ ...p, [booking.id]: '' }));
      setExtraPriceDrafts((p) => ({ ...p, [booking.id]: '' }));
      setNoticeMsg(`เพิ่มรายการ "${name}" (+฿${formatCurrency(price)}) ลงในบิลเรียบร้อย`);
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เพิ่มรายการเสริมไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleAddInventoryExtraItem = async (booking: Booking, invId: string) => {
    const item = inventoryList.find((i) => i.id === invId);
    if (!item) return;
    if (item.stock_qty <= 0) {
      setErrorMsg(`สินค้า "${item.name}" หมดสต็อกแล้ว`);
      return;
    }
    setUpdatingBookingId(booking.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const nextItems = [
        ...(booking.extra_items ?? []),
        { id: `ex-${Date.now()}`, name: item.name, price: item.unit_price },
      ];
      await updateBookingExtraItems(booking, nextItems);
      await adjustInventoryStock(item, -1, `ใช้กับคิว ${booking.booking_code}`);
      setNoticeMsg(
        `เพิ่ม "${item.name}" (+฿${formatCurrency(item.unit_price)}) และตัดสต็อก 1 ${item.unit} อัตโนมัติแล้ว`,
      );
      await Promise.all([fetchBookings(selectedDate), fetchMetaSettings()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เพิ่มอะไหล่จากสต็อกไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleRemoveExtraItem = async (booking: Booking, itemId: string) => {
    setUpdatingBookingId(booking.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const nextItems = (booking.extra_items ?? []).filter((i) => i.id !== itemId);
      await updateBookingExtraItems(booking, nextItems);
      setNoticeMsg('ลบรายการเสริมและคำนวณยอดใหม่แล้ว');
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบรายการเสริมไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleUploadInspectionPhoto = async (
    booking: Booking,
    stage: 'before' | 'after',
    file: File | undefined,
  ) => {
    if (!file) return;
    const key = `${booking.id}-${stage}`;
    setUploadingInspKey(key);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const uploaded = await uploadMediaImage(file, 'inspections', {
        maxWidth: 1080,
        quality: 0.78,
        prefix: `${booking.booking_code}-${stage}`,
      });
      await addBookingInspectionPhoto(booking, {
        stage,
        url: uploaded.url,
        note: inspNoteDrafts[booking.id] ?? '',
      });
      setInspNoteDrafts((p) => ({ ...p, [booking.id]: '' }));
      setNoticeMsg(
        `บันทึกรูปตรวจสภาพรถ (${stage === 'before' ? 'ก่อนล้าง' : 'หลังล้าง'}) เรียบร้อย`,
      );
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อัปโหลดรูปตรวจสภาพไม่สำเร็จ');
    } finally {
      setUploadingInspKey(null);
    }
  };

  const handleDeleteInspectionPhoto = async (booking: Booking, photoId: string) => {
    setUpdatingBookingId(booking.id);
    try {
      await removeBookingInspectionPhoto(booking, photoId);
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบรูปตรวจสภาพไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const handleAutoVerifySlip = async (booking: Booking) => {
    if (!booking.payment_slip_data) return;
    setVerifyingSlipId(booking.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const adminSettings = await getAdminShopSettings();
      const existingHashes = bookings
        .filter((b) => b.id !== booking.id && b.slip_verification?.image_hash)
        .map((b) => b.slip_verification!.image_hash!);

      const result = await verifyPaymentSlip({
        slipSource: booking.payment_slip_data,
        expectedAmount: booking.total_price,
        bookingCode: booking.booking_code,
        existingSlipHashes: existingHashes,
        config: {
          enabled: Boolean(adminSettings.slip_verify_enabled),
          provider: adminSettings.slip_verify_provider ?? 'local',
          endpoint: adminSettings.slip_verify_endpoint,
          apiKey: adminSettings.slip_verify_api_key,
        },
      });

      await updateBookingDetails(booking.id, { slip_verification: result });
      setNoticeMsg(result.message);
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ตรวจสลิปไม่สำเร็จ');
    } finally {
      setVerifyingSlipId(null);
    }
  };

  const handleAdminReschedule = async (booking: Booking) => {
    if (!rescheduleDate || !rescheduleSlot) {
      setErrorMsg('กรุณาเลือกวันและเวลาใหม่');
      return;
    }
    setUpdatingBookingId(booking.id);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      await rescheduleBooking({
        bookingId: booking.id,
        newDate: rescheduleDate,
        newTimeSlot: rescheduleSlot,
        actor: 'เจ้าของร้าน',
        bypassLeadTime: true,
      });
      setRescheduleBookingId(null);
      setNoticeMsg(`เลื่อนคิว ${booking.booking_code} เป็น ${formatThaiDate(rescheduleDate, 'short')} เวลา ${rescheduleSlot} น. เรียบร้อย`);
      await fetchBookings(selectedDate);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'เลื่อนคิวไม่สำเร็จ');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const dailySlots = useMemo(
    () =>
      generateTimeSlots(
        shopSettings.slot_start_time,
        shopSettings.slot_end_time,
        shopSettings.slot_interval_minutes,
      ),
    [shopSettings.slot_start_time, shopSettings.slot_end_time, shopSettings.slot_interval_minutes],
  );

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const digitsQ = q.replace(/\D/g, '');
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        b.customer_name,
        b.customer_phone,
        b.license_plate,
        b.car_model,
        b.booking_code,
        b.service_name,
      ]
        .join(' ')
        .toLowerCase();
      if (haystack.includes(q)) return true;
      if (digitsQ && b.customer_phone.replace(/\D/g, '').includes(digitsQ)) return true;
      return false;
    });
  }, [bookings, statusFilter, searchQuery]);

  if (!authChecked) {
    return (
      <div className="mx-auto flex max-w-4xl items-center justify-center px-4 py-16 text-base text-slate-600">
        <Loader2 className="mr-2 h-6 w-6 animate-spin text-[#1D4ED8]" />
        กำลังตรวจสอบสิทธิ์เข้าใช้งาน...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <OwnerEmailLogin
        shopName={shopSettings.shop_name}
        onSuccess={() => {
          void getAdminSessionInfo().then((info) => {
            setAdminSession(info);
          });
        }}
      />
    );
  }

  const today = getTodayBangkok();
  const weekdayIdx = getWeekdayIndex(selectedDate);
  const isSpecialClosed = closedDates.some((c) => c.closed_date === selectedDate);
  const isWeeklyClosed = shopSettings.closed_weekdays.includes(weekdayIdx);

  const primaryTabs: Array<{ id: AdminTab; label: string; icon: typeof ListChecks }> = isOwner
    ? [
        { id: 'bookings', label: 'คิววันนี้', icon: ListChecks },
        { id: 'analytics', label: 'ยอดขาย', icon: BarChart3 },
        { id: 'services', label: 'บริการ/ราคา', icon: Sparkles },
        { id: 'hub', label: 'เมนูร้าน', icon: LayoutGrid },
      ]
    : [
        { id: 'bookings', label: 'คิววันนี้', icon: ListChecks },
        { id: 'passes_stock', label: 'แพ็กเกจ/สต็อก', icon: Package },
      ];

  const isSubToolTab =
    isOwner &&
    activeTab !== 'bookings' &&
    activeTab !== 'analytics' &&
    activeTab !== 'services' &&
    activeTab !== 'hub';

  const subToolTitles: Record<string, string> = {
    settings: 'ตั้งค่าร้าน & วันหยุด',
    passes_stock: 'แพ็กเกจเหมา & สต็อกสินค้า',
    announcement: 'ประกาศหน้าร้าน',
    staff_reviews: 'ช่าง & รีวิวลูกค้า',
    promos: 'โค้ดส่วนลด',
    members: 'รายชื่อสมาชิก',
    gallery: 'รูปผลงานร้าน',
    logs: 'ประวัติกันโกง (Log)',
  };

  // Live actual paid revenue vs estimated revenue
  const paidRevenueToday = bookings
    .filter((b) => b.status !== 'cancelled' && b.payment_status === 'paid')
    .reduce((sum, b) => sum + Number(b.total_price ?? 0), 0);
  const unpaidCountToday = bookings.filter(
    (b) => b.status !== 'cancelled' && b.payment_status !== 'paid',
  ).length;

  const handleSelectTab = (tabId: AdminTab, nextSettingsSection?: SettingsSectionId) => {
    if (nextSettingsSection) setSettingsSection(nextSettingsSection);
    setActiveTab(tabId);
    setNoticeMsg(null);
    setErrorMsg(null);
    if (tabId === 'bookings') {
      void fetchBookings(selectedDate);
      void fetchMetaSettings();
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleNotifyPickup = async (booking: Booking) => {
    const msg = `รถเสร็จเรียบร้อย พร้อมรับรถหน้าร้านครับ (${new Date().toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })} น.)`;
    await handleAdminNoteSave(booking.id, msg);
  };

  return (
    <div className="mx-auto max-w-4xl px-4 py-4 pb-24 sm:py-6 lg:pb-10">
      {/* Slim Friendly Admin Header */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-2xs">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-lg font-bold text-[#0F172A] sm:text-xl">
              {shopSettings.shop_name}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                dataMode === 'supabase' && supabaseReady
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  dataMode === 'supabase' && supabaseReady
                    ? 'animate-pulse bg-emerald-500'
                    : 'bg-amber-500'
                }`}
              />
              <span>
                {dataMode === 'supabase'
                  ? supabaseReady
                    ? `ออนไลน์${lastLiveSync ? ` • ${lastLiveSync}` : ''}`
                    : 'รอรัน SQL'
                  : 'โหมดทดสอบ'}
              </span>
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {isOwner
              ? 'โหมดเจ้าของร้าน (สิทธิ์เต็ม)'
              : `โหมดพนักงานหน้าร้าน • ${adminSession?.name ?? 'พนักงาน'}`}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleToggleWebNotify()}
            title={webNotifyOn ? 'แจ้งเตือนเปิดอยู่' : 'เปิดแจ้งเตือนคิวใหม่'}
            className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${webNotifyOn
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-slate-200 bg-[#F8FAFC] text-slate-600'
              }`}
          >
            {webNotifyOn ? <BellRing className="h-4 w-4 text-emerald-600" /> : <BellOff className="h-4 w-4 text-slate-500" />}
            <span className="hidden sm:inline">{webNotifyOn ? 'แจ้งเตือนเปิด' : 'เปิดแจ้งเตือน'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex h-10 items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 text-xs font-bold text-rose-700 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" />
            <span>ออก</span>
          </button>
        </div>
      </div>

      {dataMode === 'supabase' && !supabaseReady && (
        <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">ยังไม่ได้รันไฟล์ database.sql ใน Supabase</p>
          {sqlEditorUrl && (
            <a
              href={sqlEditorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-amber-600 px-4 text-xs font-bold text-white"
            >
              เปิด Supabase SQL Editor
            </a>
          )}
        </div>
      )}

      {/* Super Clean Main Tabs (Owner: 4 tabs / Staff: Queue + Passes/Stock) */}
      <div className={`mt-3 grid gap-2 ${isOwner ? 'grid-cols-4' : 'grid-cols-2'}`}>
        {primaryTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id || (tab.id === 'hub' && isSubToolTab);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleSelectTab(tab.id)}
              className={`flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2 text-xs font-bold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${active
                ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white shadow-sm'
                : 'border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50'
                }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Clear Back Bar whenever inside a sub-tool opened from "เมนูร้าน" */}
      {isSubToolTab && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-[#EFF6FF] px-4 py-3">
          <button
            type="button"
            onClick={() => handleSelectTab('hub')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 text-xs font-bold text-[#1D4ED8] shadow-2xs hover:bg-blue-50"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>กลับหน้าเมนูร้าน</span>
          </button>
          <span className="truncate text-sm font-bold text-[#0F172A]">
            {subToolTitles[activeTab] ?? 'จัดการร้าน'}
          </span>
        </div>
      )}

      {/* TAB: VISUAL MENU HUB (Easy Thai Cards for Everyone in the Family) */}
      {isOwner && activeTab === 'hub' && (
        <div className="mt-4 space-y-5">
          <section>
            <h2 className="mb-2.5 text-sm font-bold text-slate-600">
              ⭐ ตั้งค่าที่ใช้บ่อย (กดเลือกได้เลย)
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleSelectTab('settings', 'schedule')}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:border-[#1D4ED8] hover:bg-blue-50/30"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                  <CalendarOff className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-base font-bold text-[#0F172A]">ปิดร้าน / วันหยุด / เวลา</p>
                  <p className="text-xs text-slate-500">ปิดวันหยุดพิเศษ วันหยุดประจำสัปดาห์ เวลาเปิด-ปิด</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('settings', 'shop')}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:border-[#1D4ED8] hover:bg-blue-50/30"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
                  <Store className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-base font-bold text-[#0F172A]">ข้อมูลร้าน & ป้าย QR</p>
                  <p className="text-xs text-slate-500">แก้ชื่อร้าน เบอร์โทร แผนที่ และโหลดป้าย QR ตั้งหน้าร้าน</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('settings', 'payment')}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:border-[#1D4ED8] hover:bg-blue-50/30"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <QrCode className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-base font-bold text-[#0F172A]">พร้อมเพย์ & สะสมแต้ม</p>
                  <p className="text-xs text-slate-500">แก้เบอร์พร้อมเพย์รับเงิน และตั้งจำนวนครั้งล้างฟรี</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('passes_stock')}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:border-[#1D4ED8] hover:bg-blue-50/30"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                  <Package className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-base font-bold text-[#0F172A]">แพ็กเกจเหมา & สต็อก</p>
                  <p className="text-xs text-slate-500">ตัดสิทธิ์ล้างรถเหมา และเช็กสต็อกอะไหล่/น้ำยา</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleSelectTab('announcement')}
                className="flex items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-2xs hover:border-[#1D4ED8] hover:bg-blue-50/30"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <Megaphone className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-base font-bold text-[#0F172A]">ประกาศหน้าร้าน</p>
                  <p className="text-xs text-slate-500">ขึ้นข้อความโปรโมชั่นหรือแจ้งข่าวหน้าเว็บลูกค้า</p>
                </div>
              </button>

              <a
                href={`${(process.env.NEXT_PUBLIC_BASE_PATH ?? '').replace(/\/+$/, '')}/board/`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3.5 rounded-2xl border border-slate-800 bg-[#0F172A] p-4 text-left text-white shadow-sm hover:bg-slate-800"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-emerald-400">
                  <MonitorPlay className="h-6 w-6" />
                </span>
                <div>
                  <p className="text-base font-bold">เปิดจอทีวีคิวสด (/board)</p>
                  <p className="text-xs text-slate-300">เปิดโชว์คิวล้างรถบนทีวีหรือ iPad ห้องรับรอง</p>
                </div>
              </a>
            </div>
          </section>

          <section>
            <h2 className="mb-2.5 text-sm font-bold text-slate-500">
              เครื่องมือเพิ่มเติม (ไม่ได้ใช้ทุกวัน)
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(
                [
                  { id: 'staff_reviews', label: 'ช่าง & รีวิว', icon: Star },
                  { id: 'promos', label: 'โค้ดส่วนลด', icon: Tag },
                  { id: 'members', label: 'รายชื่อสมาชิก', icon: Users },
                  { id: 'gallery', label: 'รูปผลงานร้าน', icon: Camera },
                  { id: 'logs', label: 'ประวัติกันโกง', icon: ShieldAlert },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectTab(item.id)}
                    className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-bold text-[#0F172A] hover:border-blue-200 hover:bg-slate-50"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-slate-500" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => handleSelectTab('settings', 'advanced')}
                className="flex min-h-[54px] items-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-left text-sm font-bold text-slate-600 hover:border-blue-200 hover:bg-slate-50"
              >
                <Settings className="h-4 w-4 shrink-0 text-slate-500" />
                <span className="truncate">ขั้นสูง (Telegram/รหัส)</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* TAB 1: BOOKINGS */}
      {activeTab === 'bookings' && (
        <div className="mt-5 space-y-5">
          {noticeMsg && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-base font-semibold text-emerald-800">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <span>{noticeMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-base font-semibold text-rose-800">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Compact Date Bar + Big Walk-in Button */}
          <div className="flex flex-col gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDays(d, -1))}
                aria-label="วันก่อนหน้า"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-slate-100"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>

              <div className="relative min-w-0 flex-1 text-center">
                <button
                  type="button"
                  onClick={() => setDatePickerOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-base font-bold text-[#0F172A] hover:bg-slate-50"
                >
                  <Calendar className="h-4 w-4 text-[#1D4ED8]" />
                  <span>{formatThaiDate(selectedDate, 'short')}</span>
                  {selectedDate === today && (
                    <span className="rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-bold text-[#1D4ED8]">
                      วันนี้
                    </span>
                  )}
                  <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${datePickerOpen ? 'rotate-180' : ''}`} />
                </button>
                {(isSpecialClosed || isWeeklyClosed) && (
                  <p className="text-[11px] font-bold text-rose-600">
                    {isSpecialClosed ? 'วันที่ร้านปิดรับคิว' : `วันหยุดประจำทุกวัน${THAI_WEEKDAYS_FULL[weekdayIdx]}`}
                  </p>
                )}

                {datePickerOpen && (
                  <div className="absolute left-1/2 top-[44px] z-40 w-[300px] -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl">
                    <ThaiCalendar
                      selectedDate={selectedDate}
                      allowPastDates
                      closedDates={closedDates}
                      closedWeekdays={shopSettings.closed_weekdays}
                      onSelectDate={(nextDate) => {
                        setSelectedDate(nextDate);
                        setDatePickerOpen(false);
                      }}
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSelectedDate((d) => addDays(d, 1))}
                aria-label="วันถัดไป"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-slate-100"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              {selectedDate !== today && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDate(today);
                    setDatePickerOpen(false);
                  }}
                  className="min-h-[44px] rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-[#1D4ED8]"
                >
                  วันนี้
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowWalkInModal(true)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#1E40AF] sm:flex-none"
              >
                <Plus className="h-4 w-4" />
                <span>เพิ่มคิวหน้าร้าน</span>
              </button>
              <button
                type="button"
                onClick={() => void fetchBookings(selectedDate)}
                aria-label="รีเฟรชคิว"
                className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:bg-slate-100"
              >
                <RefreshCw className={`h-4 w-4 ${loadingBookings ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Compact 1-Row KPI Strip (Fits on 1 row even on phones!) */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-3 text-center sm:p-4 sm:text-left">
              <p className="text-[11px] font-bold text-slate-500 sm:text-xs">คิววันนี้</p>
              <p className="mt-0.5 text-xl font-extrabold text-[#0F172A] tabular-nums sm:text-2xl">
                {summary.total - summary.cancelled}{' '}
                <span className="text-xs font-semibold text-slate-400">คัน</span>
              </p>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-[#EFF6FF]/50 p-3 text-center sm:p-4 sm:text-left">
              <p className="text-[11px] font-bold text-[#1D4ED8] sm:text-xs">รอ / กำลังล้าง</p>
              <p className="mt-0.5 text-xl font-extrabold text-[#1D4ED8] tabular-nums sm:text-2xl">
                {summary.pending + summary.washing}{' '}
                <span className="text-xs font-semibold text-blue-400">คัน</span>
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 text-center sm:p-4 sm:text-left">
              <p className="text-[11px] font-bold text-emerald-700 sm:text-xs">รับเงินแล้ว</p>
              <p className="mt-0.5 text-xl font-extrabold text-emerald-700 tabular-nums sm:text-2xl">
                ฿{formatCurrency(paidRevenueToday)}
              </p>
              {unpaidCountToday > 0 && (
                <p className="text-[10px] font-semibold text-emerald-800/70 tabular-nums">
                  รอเก็บ {unpaidCountToday} คัน
                </p>
              )}
            </div>
          </div>

          {/* Tidy Search + View Toggle on 1 Row */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ค้นหาชื่อ, เบอร์, ทะเบียน..."
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-9 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setBookingViewMode((m) => (m === 'list' ? 'timeline' : 'list'))}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors ${
                bookingViewMode === 'timeline'
                  ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {bookingViewMode === 'timeline' ? (
                <>
                  <ListChecks className="h-4 w-4" />
                  <span>ดูแบบรายการ</span>
                </>
              ) : (
                <>
                  <Columns3 className="h-4 w-4" />
                  <span>ตารางช่อง</span>
                </>
              )}
            </button>
          </div>

          {/* Clean Horizontal Status Filter Pills */}
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'all', label: `ทั้งหมด (${bookings.length})` },
                { id: 'pending', label: `รอคิว (${summary.pending})` },
                { id: 'washing', label: `กำลังล้าง (${summary.washing})` },
                { id: 'completed', label: `เสร็จแล้ว (${summary.completed})` },
                { id: 'cancelled', label: `ยกเลิก (${summary.cancelled})` },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setStatusFilter(pill.id)}
                className={`min-h-[38px] shrink-0 rounded-xl border px-3 text-xs font-bold transition-colors tabular-nums ${statusFilter === pill.id
                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {/* Bay Timeline View */}
          {bookingViewMode === 'timeline' && !loadingBookings && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-4">
              <p className="mb-3 text-sm font-bold text-[#0F172A]">
                ตารางจัดคิวตามช่องบริการ ({shopSettings.capacity_per_slot} ช่อง) • {formatThaiDate(selectedDate, 'short')}
              </p>
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC]">
                    <th className="w-20 px-3 py-2.5 font-bold text-slate-600">เวลา</th>
                    {Array.from({ length: shopSettings.capacity_per_slot }, (_, i) => i + 1).map((bay) => (
                      <th key={bay} className="px-3 py-2.5 font-bold text-[#0F172A]">
                        ช่องบริการ {bay}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 font-bold text-amber-700">ยังไม่ระบุช่อง</th>
                  </tr>
                </thead>
                <tbody>
                  {dailySlots.map((slot) => {
                    const slotBookings = filteredBookings.filter(
                      (b) => b.time_slot === slot && b.status !== 'cancelled',
                    );
                    const unassigned = slotBookings.filter((b) => !b.bay_number);
                    return (
                      <tr key={slot} className="border-b border-slate-100 align-top">
                        <td className="px-3 py-3 font-bold text-[#1D4ED8] tabular-nums">{slot} น.</td>
                        {Array.from({ length: shopSettings.capacity_per_slot }, (_, i) => i + 1).map((bay) => {
                          const bayItems = slotBookings.filter((b) => b.bay_number === bay);
                          return (
                            <td key={bay} className="px-2 py-2">
                              {bayItems.length === 0 ? (
                                <span className="inline-block rounded-lg border border-dashed border-slate-200 px-2.5 py-1.5 text-[11px] text-slate-400">
                                  ว่าง
                                </span>
                              ) : (
                                <div className="space-y-1.5">
                                  {bayItems.map((item) => (
                                    <div
                                      key={item.id}
                                      className={`rounded-xl border p-2 ${BOOKING_STATUS_META[item.status].badgeClass}`}
                                    >
                                      <p className="font-bold text-[#0F172A]">
                                        {item.customer_name} {item.license_plate ? `(${item.license_plate})` : ''}
                                      </p>
                                      <p className="truncate text-[11px]">{item.service_name}</p>
                                      {item.assigned_staff && (
                                        <p className="text-[11px] font-semibold">ช่าง: {item.assigned_staff}</p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          );
                        })}
                        <td className="px-2 py-2">
                          {unassigned.length > 0 && (
                            <div className="space-y-1.5">
                              {unassigned.map((item) => (
                                <div
                                  key={item.id}
                                  className="rounded-xl border border-amber-200 bg-amber-50 p-2"
                                >
                                  <p className="font-bold text-[#0F172A]">
                                    {item.customer_name} {item.license_plate ? `(${item.license_plate})` : ''}
                                  </p>
                                  <p className="truncate text-[11px] text-amber-900">{item.service_name}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Booking Cards List */}
          {loadingBookings && bookings.length === 0 ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-base text-slate-500">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1D4ED8]" />
              กำลังโหลดรายการคิว...
            </div>
          ) : bookingViewMode === 'timeline' ? null : filteredBookings.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
              <p className="text-lg font-bold text-[#0F172A]">ยังไม่มีรายการคิวในช่วงที่เลือก</p>
              <p className="mt-1 text-sm text-slate-500">
                ลูกค้าจองออนไลน์หรือกดปุ่ม &quot;เพิ่มคิวหน้าร้าน&quot; ด้านบนได้ทันที
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredBookings.map((booking) => {
                const meta = BOOKING_STATUS_META[booking.status];
                const isBusy = updatingBookingId === booking.id;
                const isConfirmingCancel = confirmCancelId === booking.id;

                return (
                  <article
                    key={booking.id}
                    className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-6"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-14 min-w-[82px] flex-col items-center justify-center rounded-2xl bg-[#EFF6FF] px-3 text-[#1D4ED8]">
                          <span className="text-xl font-bold tabular-nums leading-none">
                            {booking.time_slot}
                          </span>
                          <span className="mt-1 text-[11px] font-semibold">
                            ~{booking.duration_minutes} น.
                          </span>
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-xl font-bold text-[#0F172A]">
                              {booking.customer_name}
                            </h3>
                            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 tabular-nums">
                              {booking.booking_code}
                            </span>
                            {booking.booking_source === 'walkin' && (
                              <span className="rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-bold text-[#1D4ED8]">
                                หน้าร้าน / โทรจอง
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-base font-medium text-slate-700">
                            {booking.service_name}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${meta.badgeClass}`}
                          >
                            <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
                            {meta.label}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-1 text-xs font-bold ${
                              PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'].badgeClass
                            }`}
                          >
                            {PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'].label}
                          </span>
                        </div>
                        <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                          ฿{formatCurrency(booking.total_price)}
                        </span>
                      </div>
                    </div>

                    {/* Prominent License Plate & Car Info Strip */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="inline-flex items-center rounded-xl border-2 border-[#0F172A] bg-white px-3.5 py-1 text-lg font-extrabold tracking-wide text-[#0F172A] shadow-2xs">
                          {booking.license_plate?.trim() || 'ไม่ระบุทะเบียน'}
                        </span>
                        <span className="text-sm font-bold text-slate-700">
                          {CAR_TYPE_LABELS[booking.car_type]}
                          {booking.car_model ? ` • ${booking.car_model}` : ''}
                        </span>
                        {booking.bay_number && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] px-2.5 py-1 text-xs font-bold text-white tabular-nums">
                            <Wrench className="h-3.5 w-3.5 text-blue-300" />
                            ช่อง {booking.bay_number}
                          </span>
                        )}
                        {booking.assigned_staff && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-blue-100 px-2.5 py-1 text-xs font-bold text-[#1D4ED8]">
                            ช่าง: {booking.assigned_staff}
                          </span>
                        )}
                      </div>
                      <a
                        href={`tel:${booking.customer_phone}`}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1.5 text-sm font-bold text-[#1D4ED8] hover:bg-blue-50 tabular-nums"
                      >
                        <Phone className="h-4 w-4" />
                        {formatPhoneDisplay(booking.customer_phone)}
                      </a>
                    </div>

                    {booking.customer_note?.trim() && (
                      <div className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-bold text-amber-950">
                        <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                        <span>หมายเหตุลูกค้า: {booking.customer_note}</span>
                      </div>
                    )}

                    {/* 1-Click Floor Quick Actions: Progressive Status + Instant Payment + Pickup Alert */}
                    {booking.status !== 'cancelled' && (
                      <div className="mt-3.5 flex flex-wrap items-center gap-2">
                        {booking.status === 'pending' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusUpdate(booking.id, 'washing')}
                            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#1E40AF] disabled:opacity-50 sm:flex-none"
                          >
                            <Droplets className="h-4 w-4" />
                            <span>เริ่มล้าง</span>
                          </button>
                        )}

                        {booking.status === 'washing' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleStatusUpdate(booking.id, 'completed')}
                            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 sm:flex-none"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            <span>ล้างเสร็จแล้ว</span>
                          </button>
                        )}

                        {booking.status === 'completed' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleNotifyPickup(booking)}
                              className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#1D4ED8] px-4 text-sm font-bold text-white shadow-xs hover:bg-[#1E40AF] disabled:opacity-50 sm:flex-none"
                            >
                              <BellRing className="h-4 w-4" />
                              <span>แจ้งเตือนรับรถ</span>
                            </button>

                            {booking.payment_status !== 'paid' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handlePaymentUpdate(booking.id, 'paid', 'cash')}
                                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 sm:flex-none"
                              >
                                <Check className="h-4 w-4" />
                                <span>รับรถแล้ว / รับเงินสด</span>
                              </button>
                            )}
                          </>
                        )}

                        {/* 1-Click Payment Recording Buttons directly on Queue Card */}
                        {booking.payment_status !== 'paid' && booking.status !== 'completed' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handlePaymentUpdate(booking.id, 'paid', 'cash')}
                              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-300 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                            >
                              <Banknote className="h-4 w-4" />
                              <span>รับเงินสด</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handlePaymentUpdate(booking.id, 'paid', 'promptpay')}
                              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-blue-200 bg-[#EFF6FF] px-3.5 text-xs font-bold text-[#1D4ED8] hover:bg-blue-100 disabled:opacity-50"
                            >
                              <QrCode className="h-4 w-4" />
                              <span>รับโอนแล้ว</span>
                            </button>
                          </>
                        )}

                        {booking.payment_slip_data && (
                          <button
                            type="button"
                            onClick={() => setPreviewSlipBooking(booking)}
                            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                          >
                            <Eye className="h-4 w-4" />
                            <span>ตรวจสลิป</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCardIds((prev) => ({
                              ...prev,
                              [booking.id]: !prev[booking.id],
                            }))
                          }
                          className="ml-auto inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <span>{expandedCardIds[booking.id] ? 'ซ่อนรายละเอียด' : 'จัดการเพิ่มเติม'}</span>
                          <ChevronDown
                            className={`h-4 w-4 transition-transform ${
                              expandedCardIds[booking.id] ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                      </div>
                    )}

                    {/* Collapsible Advanced Tools (Bay, Staff, Reschedule, Extra Items, Inspection Photos, Cancel) */}
                    {booking.status !== 'cancelled' && expandedCardIds[booking.id] && (
                      <div className="mt-3 space-y-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                        {/* Bay picker */}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                            <Wrench className="h-4 w-4 text-[#1D4ED8]" />
                            ช่องบริการ:
                          </span>
                          {Array.from(
                            { length: Math.max(1, shopSettings.capacity_per_slot || 2) },
                            (_, idx) => idx + 1,
                          ).map((bayNo) => {
                            const activeBay = booking.bay_number === bayNo;
                            return (
                              <button
                                key={bayNo}
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleBayUpdate(booking.id, bayNo)}
                                className={`min-h-[42px] rounded-xl border px-3.5 py-1.5 text-sm font-bold transition-colors tabular-nums ${activeBay
                                  ? 'border-[#0F172A] bg-[#0F172A] text-white'
                                  : 'border-slate-200 bg-white text-[#0F172A] hover:border-[#1D4ED8]'
                                  }`}
                              >
                                ช่อง {bayNo}
                              </button>
                            );
                          })}
                          {booking.bay_number && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleBayUpdate(booking.id, null)}
                              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                            >
                              ล้างช่อง
                            </button>
                          )}
                        </div>

                        {/* Staff Assignment + Admin Reschedule + Receipt */}
                        <div className="flex flex-col gap-2 border-t border-slate-200/80 pt-3 sm:flex-row sm:items-center sm:justify-between">
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              type="text"
                              value={staffDrafts[booking.id] ?? booking.assigned_staff ?? ''}
                              onChange={(e) =>
                                setStaffDrafts((prev) => ({
                                  ...prev,
                                  [booking.id]: e.target.value,
                                }))
                              }
                              placeholder="ระบุชื่อช่างผู้ดูแล (เช่น ช่างเอก)"
                              className="min-h-[40px] w-full max-w-[240px] rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleStaffSave(
                                  booking.id,
                                  staffDrafts[booking.id] ?? booking.assigned_staff ?? '',
                                )
                              }
                              className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F172A] hover:bg-slate-100"
                            >
                              <Check className="h-3.5 w-3.5 text-[#1D4ED8]" />
                              <span>บันทึกช่าง</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {booking.status !== 'completed' && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (rescheduleBookingId === booking.id) {
                                    setRescheduleBookingId(null);
                                  } else {
                                    setRescheduleBookingId(booking.id);
                                    setRescheduleDate(booking.booking_date);
                                    setRescheduleSlot(booking.time_slot);
                                  }
                                }}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F172A] hover:bg-slate-100"
                              >
                                <CalendarClock className="h-3.5 w-3.5 text-[#1D4ED8]" />
                                <span>เลื่อนวัน/เวลา</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void downloadBookingReceiptPng(booking, shopSettings)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 text-xs font-bold text-[#1D4ED8] hover:bg-blue-50"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>ใบเสร็จ (.png)</span>
                            </button>
                          </div>
                        </div>

                        {rescheduleBookingId === booking.id && (
                          <div className="rounded-xl border border-blue-200 bg-white p-3 space-y-2.5">
                            <p className="text-xs font-bold text-[#0F172A]">เลื่อนวันและเวลาคิวนี้</p>
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="date"
                                value={rescheduleDate}
                                onChange={(e) => setRescheduleDate(e.target.value)}
                                className="min-h-[40px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm font-semibold"
                              />
                              <select
                                value={rescheduleSlot}
                                onChange={(e) => setRescheduleSlot(e.target.value)}
                                className="min-h-[40px] rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm font-semibold"
                              >
                                {dailySlots.map((sl) => (
                                  <option key={sl} value={sl}>
                                    {sl} น.
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAdminReschedule(booking)}
                                className="min-h-[40px] rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white hover:bg-[#1E40AF]"
                              >
                                ยืนยันเลื่อนคิว
                              </button>
                              <button
                                type="button"
                                onClick={() => setRescheduleBookingId(null)}
                                className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-600"
                              >
                                ปิด
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Admin Note to Customer */}
                        <div className="border-t border-slate-200/80 pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                              <BellRing className="h-4 w-4 text-[#1D4ED8]" />
                              ข้อความแจ้งลูกค้า (ขึ้นโชว์หน้าเช็กสถานะทันที)
                            </span>
                            {booking.admin_note?.trim() && (
                              <span className="text-xs font-semibold text-emerald-700">
                                แสดงอยู่: &quot;{booking.admin_note}&quot;
                              </span>
                            )}
                          </div>

                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {ADMIN_NOTE_PRESETS.map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAdminNoteSave(booking.id, preset)}
                                className="min-h-[38px] rounded-xl border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 disabled:opacity-50"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>

                          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                            <input
                              type="text"
                              value={adminNoteDrafts[booking.id] ?? booking.admin_note ?? ''}
                              onChange={(e) =>
                                setAdminNoteDrafts((prev) => ({
                                  ...prev,
                                  [booking.id]: e.target.value,
                                }))
                              }
                              placeholder="พิมพ์ข้อความแจ้งลูกค้า เช่น รถเสร็จแล้วครับ รับรถได้เลย..."
                              className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] outline-none focus:border-[#1D4ED8]"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleAdminNoteSave(
                                  booking.id,
                                  adminNoteDrafts[booking.id] ?? booking.admin_note ?? '',
                                )
                              }
                              className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              <Send className="h-4 w-4" />
                              <span>ส่งข้อความ</span>
                            </button>
                          </div>
                        </div>
                        {/* Payment Verification & Cash/PromptPay Controls */}
                        <div className="border-t border-slate-200/80 pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                                {booking.payment_method === 'promptpay' ? (
                                  <QrCode className="h-4 w-4 text-[#1D4ED8]" />
                                ) : (
                                  <Banknote className="h-4 w-4 text-emerald-600" />
                                )}
                                การชำระเงิน (
                                {booking.payment_method === 'promptpay' ? 'PromptPay' : 'เงินสด'}):
                              </span>
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'].badgeClass
                                  }`}
                              >
                                {PAYMENT_STATUS_META[booking.payment_status ?? 'unpaid'].label}
                              </span>
                            </div>

                            {booking.payment_slip_data && (
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={verifyingSlipId === booking.id}
                                  onClick={() => void handleAutoVerifySlip(booking)}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                                >
                                  {verifyingSlipId === booking.id ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <ShieldCheck className="h-3.5 w-3.5" />
                                  )}
                                  <span>ตรวจสลิปอัตโนมัติ</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPreviewSlipBooking(booking)}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3 py-1 text-xs font-bold text-[#1D4ED8] hover:bg-blue-50"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>ดูรูปสลิปโอนเงิน</span>
                                </button>
                              </div>
                            )}
                          </div>

                          {booking.slip_verification && (
                            <div
                              className={`mt-2 rounded-xl border px-3 py-2 text-xs font-semibold ${booking.slip_verification.status === 'verified'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : booking.slip_verification.status === 'duplicate' ||
                                  booking.slip_verification.status === 'mismatch'
                                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                                  : 'border-amber-200 bg-amber-50 text-amber-800'
                                }`}
                            >
                              {booking.slip_verification.message}
                            </div>
                          )}

                          <div className="mt-2 flex flex-wrap gap-2">
                            {booking.payment_status === 'paid' ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handlePaymentUpdate(
                                    booking.id,
                                    'unpaid',
                                    booking.payment_method,
                                  )
                                }
                                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-100"
                              >
                                ยกเลิกสถานะจ่ายแล้ว
                              </button>
                            ) : booking.payment_status === 'slip_uploaded' ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handlePaymentUpdate(booking.id, 'paid', 'promptpay')
                                  }
                                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                  <span>ยืนยันรับเงิน (สลิปถูกต้อง)</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handlePaymentUpdate(booking.id, 'rejected', 'promptpay')
                                  }
                                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-sm font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                >
                                  <Ban className="h-4 w-4" />
                                  <span>สลิปไม่ถูกต้อง</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handlePaymentUpdate(booking.id, 'paid', 'cash')
                                  }
                                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  <Banknote className="h-4 w-4" />
                                  <span>รับเงินสดแล้ว</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handlePaymentUpdate(booking.id, 'paid', 'promptpay')
                                  }
                                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-1.5 text-sm font-bold text-[#1D4ED8] hover:bg-blue-50 disabled:opacity-50"
                                >
                                  <QrCode className="h-4 w-4" />
                                  <span>รับโอน PromptPay แล้ว</span>
                                </button>
                                {(() => {
                                  const cleanBPhone = normalizePhone(booking.customer_phone);
                                  const matchPass = washPasses.find(
                                    (p) =>
                                      p.is_active &&
                                      p.used_credits < p.total_credits &&
                                      (!p.expires_at || p.expires_at >= today) &&
                                      normalizePhone(p.customer_phone) === cleanBPhone,
                                  );
                                  if (!matchPass) return null;
                                  const rem = matchPass.total_credits - matchPass.used_credits;
                                  return (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleRedeemWashPassForBooking(booking, matchPass)}
                                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-1.5 text-sm font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                                    >
                                      <Sparkles className="h-4 w-4 text-emerald-600" />
                                      <span>ตัดแพ็กเกจเหมา 1 ครั้ง (เหลือ {rem})</span>
                                    </button>
                                  );
                                })()}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Staff Assignment */}
                        <div className="border-t border-slate-200/80 pt-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                              <UserCog className="h-4 w-4 text-[#1D4ED8]" />
                              ช่างผู้ดูแล:
                            </span>
                            <select
                              value={staffDrafts[booking.id] ?? booking.assigned_staff ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setStaffDrafts((prev) => ({ ...prev, [booking.id]: val }));
                                void handleStaffSave(booking.id, val);
                              }}
                              disabled={isBusy}
                              className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                            >
                              <option value="">-- ยังไม่ระบุช่าง --</option>
                              {staffList.map((st) => (
                                <option key={st.id} value={st.name}>
                                  {st.name} ({st.role})
                                </option>
                              ))}
                              {booking.assigned_staff &&
                                !staffList.some((st) => st.name === booking.assigned_staff) && (
                                  <option value={booking.assigned_staff}>
                                    {booking.assigned_staff}
                                  </option>
                                )}
                            </select>
                          </div>
                        </div>

                        {/* On-site Extra Items / Accessories */}
                        <div className="border-t border-slate-200/80 pt-3">
                          <p className="text-sm font-bold text-[#0F172A]">
                            รายการเสริม / อะไหล่หน้างาน ({booking.extra_items?.length ?? 0})
                          </p>
                          {booking.extra_items && booking.extra_items.length > 0 && (
                            <div className="mt-2 space-y-1.5">
                              {booking.extra_items.map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                                >
                                  <span className="font-semibold text-[#0F172A]">+ {item.name}</span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-[#1D4ED8] tabular-nums">
                                      ฿{formatCurrency(item.price)}
                                    </span>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleRemoveExtraItem(booking, item.id)}
                                      className="text-rose-500 hover:text-rose-700"
                                      title="ลบรายการ"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                          {inventoryList.length > 0 && (
                            <div className="mt-2">
                              <select
                                defaultValue=""
                                disabled={isBusy}
                                onChange={(e) => {
                                  if (e.target.value) {
                                    void handleAddInventoryExtraItem(booking, e.target.value);
                                    e.target.value = '';
                                  }
                                }}
                                className="min-h-[40px] w-full rounded-xl border border-blue-200 bg-[#EFF6FF] px-3 text-xs font-bold text-[#1D4ED8]"
                              >
                                <option value="">+ เลือกจากสต็อกร้าน (เพิ่มลงบิล & ตัดสต็อกอัตโนมัติ)</option>
                                {inventoryList.map((inv) => (
                                  <option key={inv.id} value={inv.id} disabled={inv.stock_qty <= 0}>
                                    {inv.name} — ฿{formatCurrency(inv.unit_price)} (คงเหลือ {inv.stock_qty} {inv.unit})
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                            <input
                              type="text"
                              value={extraNameDrafts[booking.id] ?? ''}
                              onChange={(e) =>
                                setExtraNameDrafts((p) => ({ ...p, [booking.id]: e.target.value }))
                              }
                              placeholder="เช่น ใบปัดน้ำฝน / หลอดไฟ LED / เคลือบกระจกเพิ่ม"
                              className="min-h-[40px] flex-1 rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#0F172A]"
                            />
                            <input
                              type="number"
                              min={1}
                              value={extraPriceDrafts[booking.id] ?? ''}
                              onChange={(e) =>
                                setExtraPriceDrafts((p) => ({ ...p, [booking.id]: e.target.value }))
                              }
                              placeholder="ราคา (฿)"
                              className="min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F172A] sm:w-28"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleAddExtraItem(booking)}
                              className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#0F172A] px-3.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              <span>เพิ่มในบิล</span>
                            </button>
                          </div>
                        </div>

                        {/* Pre-Wash & Post-Wash Inspection Photos */}
                        <div className="border-t border-slate-200/80 pt-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
                              <Camera className="h-4 w-4 text-[#1D4ED8]" />
                              รูปตรวจสภาพรถ ก่อน-หลัง ({booking.inspection_photos?.length ?? 0})
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                              <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 hover:bg-amber-100">
                                {uploadingInspKey === `${booking.id}-before` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ImagePlus className="h-3.5 w-3.5" />
                                )}
                                <span>+ รูปก่อนล้าง</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    void handleUploadInspectionPhoto(
                                      booking,
                                      'before',
                                      e.target.files?.[0],
                                    );
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              <label className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800 hover:bg-emerald-100">
                                {uploadingInspKey === `${booking.id}-after` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <ImagePlus className="h-3.5 w-3.5" />
                                )}
                                <span>+ รูปหลังล้าง</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    void handleUploadInspectionPhoto(
                                      booking,
                                      'after',
                                      e.target.files?.[0],
                                    );
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            </div>
                          </div>

                          <input
                            type="text"
                            value={inspNoteDrafts[booking.id] ?? ''}
                            onChange={(e) =>
                              setInspNoteDrafts((p) => ({ ...p, [booking.id]: e.target.value }))
                            }
                            placeholder="หมายเหตุสภาพรถก่อนอัปโหลดรูป (เช่น มีรอยขีดข่วนกันชนหน้าซ้าย)"
                            className="mt-2 min-h-[38px] w-full rounded-xl border border-slate-200 bg-white px-3 text-xs text-[#0F172A]"
                          />

                          {booking.inspection_photos && booking.inspection_photos.length > 0 && (
                            <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {booking.inspection_photos.map((photo) => (
                                <div
                                  key={photo.id}
                                  className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white"
                                >
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={photo.url}
                                    alt={photo.note || photo.stage}
                                    className="h-24 w-full object-cover"
                                  />
                                  <span
                                    className={`absolute left-1.5 top-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white ${photo.stage === 'before' ? 'bg-amber-600' : 'bg-emerald-600'
                                      }`}
                                  >
                                    {photo.stage === 'before' ? 'ก่อนล้าง' : 'หลังล้าง'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteInspectionPhoto(booking, photo.id)}
                                    className="absolute right-1.5 top-1.5 rounded-md bg-black/60 p-1 text-white hover:bg-rose-600"
                                    title="ลบรูป"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                  {photo.note && (
                                    <p className="truncate px-1.5 py-1 text-[10px] text-slate-600">
                                      {photo.note}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        {/* Secondary Status Reset / Cancel Row inside expanded details */}
                        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200/80 pt-3">
                          {booking.status !== 'pending' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleStatusUpdate(booking.id, 'pending')}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 hover:bg-slate-100"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>คืนสถานะรอคิว</span>
                            </button>
                          )}
                          {isConfirmingCancel ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleStatusUpdate(booking.id, 'cancelled')}
                                className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white hover:bg-rose-700"
                              >
                                ยืนยันยกเลิกคิวนี้
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(null)}
                                className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                              >
                                ไม่
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => setConfirmCancelId(booking.id)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>ยกเลิกคิวนี้</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {booking.status === 'cancelled' && (
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleStatusUpdate(booking.id, 'pending')}
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-[#0F172A] hover:bg-slate-50 disabled:opacity-50"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>คืนสถานะรอคิว</span>
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ANALYTICS & CSV EXPORT */}
      {isOwner && activeTab === 'analytics' && (
        <div className="mt-5">
          <AnalyticsManager />
        </div>
      )}

      {/* TAB: PROMO CODES */}
      {isOwner && activeTab === 'promos' && (
        <div className="mt-5">
          <PromoManager />
        </div>
      )}

      {/* TAB: STAFF & CUSTOMER REVIEWS */}
      {isOwner && activeTab === 'staff_reviews' && (
        <div className="mt-5">
          <StaffReviewsManager />
        </div>
      )}

      {/* TAB 3: MEMBER EMAIL & PASSWORD RESET MANAGER */}
      {isOwner && activeTab === 'members' && (
        <div className="mt-5">
          <MembersManager />
        </div>
      )}

      {/* TAB: WASH PASSES & INVENTORY */}
      {activeTab === 'passes_stock' && (
        <div className="mt-5">
          <WashPassInventoryManager />
        </div>
      )}

      {/* TAB 4: ANTI-FRAUD AUDIT LOGS */}
      {isOwner && activeTab === 'logs' && (
        <div className="mt-5">
          <AuditLogManager />
        </div>
      )}

      {/* TAB 3: ANNOUNCEMENT BANNER MANAGER */}
      {isOwner && activeTab === 'announcement' && (
        <div className="mt-5">
          <AnnouncementManager onUnauthorized={() => setAdminSession(null)} />
        </div>
      )}

      {/* TAB 4: SERVICE & PRICING MANAGER */}
      {isOwner && activeTab === 'services' && (
        <div className="mt-5">
          <ServiceManager onUnauthorized={() => setAdminSession(null)} />
        </div>
      )}

      {/* TAB 5: SHOP GALLERY SHOWCASE */}
      {isOwner && activeTab === 'gallery' && (
        <div className="mt-5">
          <GalleryManager />
        </div>
      )}

      {/* TAB: SHOP & SLOT SETTINGS MANAGER */}
      {isOwner && activeTab === 'settings' && (
        <div className="mt-4">
          <ShopSettingsManager
            initialSection={settingsSection}
            onUnauthorized={() => setAdminSession(null)}
            onSettingsUpdated={(updated) => setShopLocal(updated)}
          />
        </div>
      )}

      {/* Slip Fullscreen Verification Modal */}
      {previewSlipBooking && previewSlipBooking.payment_slip_data && (
        <div
          onClick={() => setPreviewSlipBooking(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#0F172A]">
                  ตรวจสลิปโอนเงิน • {previewSlipBooking.booking_code}
                </h3>
                <p className="text-sm text-slate-600 tabular-nums">
                  {previewSlipBooking.customer_name} • ยอดที่ต้องรับ:{' '}
                  <span className="font-bold text-[#1D4ED8]">
                    ฿{formatCurrency(previewSlipBooking.total_price)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSlipBooking(null)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={previewSlipBooking.payment_slip_data}
              alt="สลิปโอนเงิน"
              className="mt-4 max-h-[55vh] w-full rounded-2xl border border-slate-200 bg-slate-50 object-contain"
            />

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void handlePaymentUpdate(previewSlipBooking.id, 'paid', 'promptpay')}
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-700"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>สลิปถูกต้อง (รับเงินแล้ว)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  void handlePaymentUpdate(previewSlipBooking.id, 'rejected', 'promptpay')
                }
                className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-bold text-rose-700 hover:bg-rose-100"
              >
                <Ban className="h-4 w-4" />
                <span>สลิปไม่ถูกต้อง</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Walk-in / Phone Booking Modal */}
      {showWalkInModal && (
        <WalkInBookingModal
          defaultDate={selectedDate}
          onClose={() => setShowWalkInModal(false)}
          onCreated={(created) => {
            setShowWalkInModal(false);
            setSelectedDate(created.booking_date);
            setNoticeMsg(`เพิ่มคิวหน้าร้าน ${created.booking_code} (${created.customer_name}) เรียบร้อยแล้ว`);
            void fetchBookings(created.booking_date);
          }}
        />
      )}
    </div>
  );
}
