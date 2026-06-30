"use client";

import React, { useState, useEffect, useTransition } from "react";
import { 
  adminGetDashboardData, 
  updateBookingStatus, 
  rescheduleBooking, 
  getBookingConfig,
  getBookedSlotsForDate
} from "../actions";

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [isPending, startTransition] = useTransition();

  // Rescheduling modal state
  const [rescheduleTarget, setRescheduleTarget] = useState(null); // booking object
  const [newDate, setNewDate] = useState("");
  const [newTime, setNewTime] = useState("");
  const [config, setConfig] = useState(null);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [timeSlots, setTimeSlots] = useState([]);
  const [modalError, setModalError] = useState(null);

  // Load dashboard data
  const loadDashboard = async () => {
    setLoading(true);
    const result = await adminGetDashboardData();
    if (result.success) {
      setData(result);
    } else {
      console.error(result.error);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadDashboard();
    
    // Load config for modal calendar validation
    async function loadConfig() {
      const res = await getBookingConfig();
      if (res.success) {
        setConfig(res);
      }
    }
    loadConfig();
  }, []);

  // Update time slots in rescheduling modal
  useEffect(() => {
    if (!newDate || !config || !rescheduleTarget) return;

    async function loadSlots() {
      setLoadingSlots(true);
      setTimeSlots([]);
      setNewTime("");
      setModalError(null);

      try {
        const { settings, holidays } = config;

        // 1. Check holiday
        const isHoliday = holidays.some(h => h.holiday_date === newDate);
        if (isHoliday) {
          setModalError("วันที่เลือกเป็นวันหยุดคลินิก");
          setLoadingSlots(false);
          return;
        }

        // 2. Check closed days
        const dateObj = new Date(newDate);
        const dayOfWeek = dateObj.getDay();
        if (settings.default_closed_days.includes(dayOfWeek)) {
          setModalError("วันที่เลือกเป็นวันหยุดประจำสัปดาห์");
          setLoadingSlots(false);
          return;
        }

        // 3. Generate slots & fetch booked counts
        const startHour = parseInt(settings.clinic_start_time.split(":")[0], 10);
        const endHour = parseInt(settings.clinic_end_time.split(":")[0], 10);
        const interval = settings.slot_duration_mins;

        const res = await getBookedSlotsForDate(newDate);
        const bookedMap = {};
        if (res.success && res.slots) {
          res.slots.forEach(slot => {
            const timeStr = slot.booking_time.substring(0, 5);
            bookedMap[timeStr] = slot.count;
          });
        }

        const generatedSlots = [];
        let currentHour = startHour;
        let currentMin = 0;

        while (currentHour < endHour || (currentHour === endHour && currentMin === 0)) {
          const timeString = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;
          
          if (currentHour === endHour && currentMin === 0) {
            break;
          }

          const bookedCount = bookedMap[timeString] || 0;
          const maxCapacity = settings.max_bookings_per_slot;
          
          // Allow current slot to be counted as available if this is the user's current slot
          const targetTimeFormatted = rescheduleTarget.booking_time.substring(0, 5);
          const isSameSlot = rescheduleTarget.booking_date === newDate && targetTimeFormatted === timeString;
          const adjustedBookedCount = isSameSlot ? Math.max(0, bookedCount - 1) : bookedCount;
          const availableCount = Math.max(0, maxCapacity - adjustedBookedCount);

          generatedSlots.push({
            time: timeString,
            available: availableCount,
            total: maxCapacity,
            isFull: availableCount === 0
          });

          currentMin += interval;
          if (currentMin >= 60) {
            currentHour += Math.floor(currentMin / 60);
            currentMin = currentMin % 60;
          }
        }

        setTimeSlots(generatedSlots);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingSlots(false);
      }
    }
    loadSlots();
  }, [newDate, config, rescheduleTarget]);

  // Handle status update (Confirm, Complete, Cancel)
  const handleStatusUpdate = (id, newStatus) => {
    if (!confirm(`คุณต้องการปรับปรุงสถานะคิวเป็น "${newStatus}" ใช่หรือไม่?`)) return;

    startTransition(async () => {
      const res = await updateBookingStatus(id, newStatus);
      if (res.success) {
        loadDashboard();
      } else {
        alert(res.error);
      }
    });
  };

  // Handle Reschedule submit
  const handleRescheduleSubmit = (e) => {
    e.preventDefault();
    if (!newDate || !newTime || !rescheduleTarget) return;

    startTransition(async () => {
      const res = await rescheduleBooking(rescheduleTarget.id, newDate, newTime);
      if (res.success) {
        setRescheduleTarget(null);
        setNewDate("");
        setNewTime("");
        loadDashboard();
      } else {
        setModalError(res.error);
      }
    });
  };

  // Filter logic
  const filteredBookings = data?.bookings.filter((b) => {
    const nameMatch = `${b.prefix}${b.first_name} ${b.last_name}`.toLowerCase().includes(search.toLowerCase());
    const phoneMatch = b.phone_primary.includes(search) || (b.phone_secondary && b.phone_secondary.includes(search));
    const citizenMatch = b.citizen_id.includes(search);
    const dateMatch = b.booking_date.includes(search);
    const textMatch = nameMatch || phoneMatch || citizenMatch || dateMatch;

    const statusMatch = statusFilter === "all" || b.status === statusFilter;

    return textMatch && statusMatch;
  }) || [];

  return (
    <div>
      {/* Upper header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-extrabold text-slate-800">แผงควบคุมระบบจัดการคิว</h1>
          <p className="text-sm text-slate-500 mt-1">ยินดีต้อนรับผู้ดูแลระบบ สามารถอัปเดต ยืนยัน หรือเลื่อนนัดหมายคนไข้ได้ที่นี่</p>
        </div>
        <button
          onClick={loadDashboard}
          className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 font-semibold border border-slate-200 rounded-xl text-sm transition-all duration-200 flex items-center gap-1.5 shrink-0 shadow-sm"
        >
          <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 1121.21 18.89M9 11l3-3m0 0l3 3m-3-3v12" />
          </svg>
          รีเฟรชข้อมูล
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-teal-500 border-t-transparent"></div>
          <p className="mt-4 text-slate-500 text-sm font-medium">กำลังดึงข้อมูลแดชบอร์ด...</p>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Stats Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {/* Stat 1 */}
            <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm flex items-center gap-4">
              <div className="p-3.5 bg-teal-50 text-teal-600 rounded-xl">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">คิววันนี้</span>
                <span className="text-2xl font-black text-slate-800">{data.stats.todayBookings} คิว</span>
              </div>
            </div>

            {/* Stat 2 */}
            <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm flex items-center gap-4">
              <div className="p-3.5 bg-amber-50 text-amber-600 rounded-xl">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">รออนุมัติ</span>
                <span className="text-2xl font-black text-amber-600">{data.stats.pendingBookings} คิว</span>
              </div>
            </div>

            {/* Stat 3 */}
            <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm flex items-center gap-4">
              <div className="p-3.5 bg-indigo-50 text-indigo-600 rounded-xl">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                </svg>
              </div>
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">การจองทั้งหมด</span>
                <span className="text-2xl font-black text-slate-800">{data.stats.totalBookings} รายการ</span>
              </div>
            </div>

            {/* Stat 4 */}
            <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm flex items-center gap-4">
              <div className="p-3.5 bg-emerald-50 text-emerald-600 rounded-xl">
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" />
                </svg>
              </div>
              <div>
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">งานบริการฟัน</span>
                <span className="text-2xl font-black text-slate-800">{data.stats.activeServices} บริการ</span>
              </div>
            </div>
          </div>

          {/* Booking List Container */}
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            {/* Filters panel */}
            <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="relative w-full sm:max-w-xs">
                <input
                  type="text"
                  placeholder="ค้นหาชื่อ, เบอร์โทร, วันจอง..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm bg-white"
                />
                <svg className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>

              {/* Status Tab buttons */}
              <div className="flex overflow-x-auto p-1 bg-slate-200/50 backdrop-blur rounded-xl shrink-0 w-full sm:w-auto">
                {["all", "pending", "confirmed", "completed", "cancelled"].map((status) => {
                  const labelMap = {
                    all: "ทั้งหมด",
                    pending: "รออนุมัติ",
                    confirmed: "ยืนยันแล้ว",
                    completed: "เสร็จสิ้น",
                    cancelled: "ยกเลิกแล้ว"
                  };
                  return (
                    <button
                      key={status}
                      onClick={() => setStatusFilter(status)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg shrink-0 transition-all duration-200 ${
                        statusFilter === status
                          ? "bg-white text-teal-600 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      {labelMap[status]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-4 px-6">Queue ID</th>
                    <th className="py-4 px-6">ชื่อผู้ป่วย</th>
                    <th className="py-4 px-6">ข้อมูลติดต่อ</th>
                    <th className="py-4 px-6">บริการ</th>
                    <th className="py-4 px-6">วัน/เวลาจอง</th>
                    <th className="py-4 px-6">สถานะ</th>
                    <th className="py-4 px-6 text-center">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm text-slate-700">
                  {filteredBookings.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                        ไม่พบคิวการจองในระบบที่ตรงตามเงื่อนไข
                      </td>
                    </tr>
                  ) : (
                    filteredBookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="py-4.5 px-6 font-bold text-slate-400">#{b.id}</td>
                        <td className="py-4.5 px-6">
                          <div className="font-semibold text-slate-800">{b.prefix}{b.first_name} {b.last_name}</div>
                          <div className="text-[10px] text-slate-400 font-medium mt-0.5">บัตรประชาชน: {b.citizen_id}</div>
                        </td>
                        <td className="py-4.5 px-6 text-xs space-y-0.5 font-medium text-slate-600">
                          <div>📞 {b.phone_primary}</div>
                          {b.phone_secondary && <div className="text-slate-400">📞 {b.phone_secondary} (สำรอง)</div>}
                          {b.line_id && <div className="text-teal-600 font-semibold">Line: {b.line_id}</div>}
                        </td>
                        <td className="py-4.5 px-6">
                          <span className="font-semibold block text-slate-800 text-xs">{b.service_name}</span>
                          <span className="text-[10px] font-bold text-slate-400 block mt-0.5">฿{parseFloat(b.service_price || "0").toLocaleString()}</span>
                        </td>
                        <td className="py-4.5 px-6">
                          <div className="font-semibold text-slate-800">
                            {new Date(b.booking_date).toLocaleDateString('th-TH', { dateStyle: 'medium' })}
                          </div>
                          <div className="text-xs font-bold text-teal-600 mt-0.5">
                            ⏰ {b.booking_time.substring(0, 5)} น.
                          </div>
                        </td>
                        <td className="py-4.5 px-6">
                          {b.status === "pending" && (
                            <span className="bg-amber-50 text-amber-600 border border-amber-200/50 text-[10px] font-bold px-2.5 py-1 rounded-full">
                              รออนุมัติ
                            </span>
                          )}
                          {b.status === "confirmed" && (
                            <span className="bg-sky-50 text-sky-600 border border-sky-200/50 text-[10px] font-bold px-2.5 py-1 rounded-full">
                              ยืนยันแล้ว
                            </span>
                          )}
                          {b.status === "completed" && (
                            <span className="bg-emerald-50 text-emerald-600 border border-emerald-200/50 text-[10px] font-bold px-2.5 py-1 rounded-full">
                              เสร็จสิ้น
                            </span>
                          )}
                          {b.status === "cancelled" && (
                            <span className="bg-rose-50 text-rose-600 border border-rose-200/50 text-[10px] font-bold px-2.5 py-1 rounded-full">
                              ยกเลิกแล้ว
                            </span>
                          )}
                        </td>
                        <td className="py-4.5 px-6">
                          <div className="flex items-center justify-center gap-1.5">
                            {b.status === "pending" && (
                              <button
                                onClick={() => handleStatusUpdate(b.id, "confirmed")}
                                className="px-2.5 py-1.5 bg-sky-500 hover:bg-sky-600 text-white font-bold text-xs rounded-lg transition-colors shadow-sm shadow-sky-500/10"
                                title="ยืนยันการนัดหมาย"
                              >
                                ยืนยัน
                              </button>
                            )}

                            {b.status === "confirmed" && (
                              <button
                                onClick={() => handleStatusUpdate(b.id, "completed")}
                                className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-lg transition-colors shadow-sm shadow-emerald-500/10"
                                title="รักษาเรียบร้อยแล้ว"
                              >
                                เสร็จสิ้น
                              </button>
                            )}

                            {(b.status === "pending" || b.status === "confirmed") && (
                              <>
                                <button
                                  onClick={() => {
                                    setRescheduleTarget(b);
                                    setNewDate(b.booking_date);
                                    setNewTime("");
                                    setTimeSlots([]);
                                    setModalError(null);
                                  }}
                                  className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-lg transition-colors shadow-sm shadow-amber-500/10"
                                  title="เลื่อนคิวคนไข้"
                                >
                                  เลื่อนคิว
                                </button>
                                <button
                                  onClick={() => handleStatusUpdate(b.id, "cancelled")}
                                  className="px-2.5 py-1.5 bg-rose-500 hover:bg-rose-600 text-white font-bold text-xs rounded-lg transition-colors shadow-sm shadow-rose-500/10"
                                  title="ยกเลิกคิวนัดหมาย"
                                >
                                  ยกเลิก
                                </button>
                              </>
                            )}
                            
                            {/* Inactive indicators */}
                            {(b.status === "completed" || b.status === "cancelled") && (
                              <span className="text-slate-400 text-xs font-semibold italic">ไม่มีรายการ</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Rescheduling Modal Dialog */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white border border-slate-100 rounded-3xl w-full max-w-xl shadow-2xl p-6 sm:p-8 animate-scale-up">
            <div className="flex justify-between items-center pb-4 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-800">เลื่อนคิวนัดหมายคนไข้</h3>
              <button
                onClick={() => setRescheduleTarget(null)}
                className="text-slate-400 hover:text-slate-600 transition-colors"
              >
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleRescheduleSubmit} className="mt-6 space-y-6">
              <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 text-xs space-y-1 text-slate-600">
                <div><span className="font-bold text-slate-400">คนไข้:</span> {rescheduleTarget.prefix}{rescheduleTarget.first_name} {rescheduleTarget.last_name}</div>
                <div><span className="font-bold text-slate-400">บริการ:</span> {rescheduleTarget.service_name}</div>
                <div>
                  <span className="font-bold text-slate-400">คิวเดิม:</span> {new Date(rescheduleTarget.booking_date).toLocaleDateString('th-TH', { dateStyle: 'medium' })} เวลา {rescheduleTarget.booking_time.substring(0, 5)} น.
                </div>
              </div>

              {/* Date Input */}
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-2">เลือกวันนัดหมายใหม่</label>
                <input
                  type="date"
                  required
                  min={new Date().toISOString().split("T")[0]}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm bg-white"
                />
              </div>

              {/* Time Slots */}
              <div>
                <label className="block text-sm font-semibold text-slate-600 mb-2">เลือกเวลานัดหมายใหม่</label>
                
                {!newDate ? (
                  <div className="flex items-center justify-center h-24 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                    <p className="text-slate-400 text-xs">ระบุวันที่นัดหมายก่อน</p>
                  </div>
                ) : loadingSlots ? (
                  <div className="flex items-center justify-center h-24">
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-teal-500 border-t-transparent"></div>
                  </div>
                ) : modalError ? (
                  <div className="p-3.5 bg-rose-50 border border-rose-100 text-rose-500 rounded-xl text-xs font-semibold text-center">
                    ⚠️ {modalError}
                  </div>
                ) : timeSlots.length === 0 ? (
                  <div className="flex items-center justify-center h-24 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                    <p className="text-slate-400 text-xs">ไม่มีเวลาเปิดทำการในวันนี้</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {timeSlots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={slot.isFull}
                        onClick={() => setNewTime(slot.time)}
                        className={`py-2 px-1 rounded-xl border text-center text-xs transition-all duration-150 ${
                          slot.isFull
                            ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
                            : newTime === slot.time
                            ? "bg-teal-500 border-teal-500 text-white font-bold"
                            : "bg-white border-slate-200 hover:border-teal-500 text-slate-700 hover:bg-teal-50/10"
                        }`}
                      >
                        <div className="font-semibold">{slot.time}</div>
                        <div className="text-[9px] mt-0.5 text-slate-400">
                          {slot.isFull ? "เต็ม" : `ว่าง ${slot.available}`}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition-colors"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={!newDate || !newTime || isPending}
                  className="px-5 py-2 bg-teal-500 hover:bg-teal-600 text-white font-bold rounded-xl text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                >
                  {isPending && <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>}
                  ยืนยันการเลื่อนนัด
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
