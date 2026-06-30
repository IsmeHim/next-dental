"use client";

import React, { useState, useEffect, useTransition } from "react";
import { getBookingConfig, updateSettings, manageService } from "../../actions";

export default function SettingsManager() {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  // Settings states
  const [defaultClosedDays, setDefaultClosedDays] = useState([]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("17:00");
  const [slotDuration, setSlotDuration] = useState(60);
  const [maxCapacity, setMaxCapacity] = useState(2);
  const [settingsFeedback, setSettingsFeedback] = useState(null);

  // Services manager states
  const [services, setServices] = useState([]);
  const [serviceName, setServiceName] = useState("");
  const [serviceDesc, setServiceDesc] = useState("");
  const [serviceDuration, setServiceDuration] = useState(30);
  const [servicePrice, setServicePrice] = useState(0);
  const [editingService, setEditingService] = useState(null); // service object when editing
  const [servicesFeedback, setServicesFeedback] = useState(null);

  // Load configs
  const loadConfig = async () => {
    setLoading(true);
    setSettingsFeedback(null);
    setServicesFeedback(null);
    const res = await getBookingConfig();
    if (res.success) {
      setConfig(res);
      setDefaultClosedDays(res.settings.default_closed_days);
      setStartTime(res.settings.clinic_start_time.substring(0, 5));
      setEndTime(res.settings.clinic_end_time.substring(0, 5));
      setSlotDuration(res.settings.slot_duration_mins);
      setMaxCapacity(res.settings.max_bookings_per_slot);
      setServices(res.services);
    } else {
      console.error(res.error);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadConfig();
  }, []);

  // Handle closed day checkbox change
  const handleDayCheckboxChange = (dayNum) => {
    if (defaultClosedDays.includes(dayNum)) {
      setDefaultClosedDays(defaultClosedDays.filter(d => d !== dayNum));
    } else {
      setDefaultClosedDays([...defaultClosedDays, dayNum].sort());
    }
  };

  // Handle settings update
  const handleSettingsSubmit = (e) => {
    e.preventDefault();
    setSettingsFeedback(null);

    const payload = {
      default_closed_days: defaultClosedDays,
      clinic_start_time: startTime,
      clinic_end_time: endTime,
      slot_duration_mins: parseInt(slotDuration, 10),
      max_bookings_per_slot: parseInt(maxCapacity, 10)
    };

    startTransition(async () => {
      const res = await updateSettings(payload);
      if (res.success) {
        setSettingsFeedback({ type: "success", text: res.message });
        loadConfig();
      } else {
        setSettingsFeedback({ type: "error", text: res.error });
      }
    });
  };

  // Handle Add/Edit service
  const handleServiceSubmit = (e) => {
    e.preventDefault();
    setServicesFeedback(null);

    if (!serviceName.trim()) {
      setServicesFeedback({ type: "error", text: "กรุณาระบุชื่อบริการ" });
      return;
    }

    const payload = {
      name: serviceName.trim(),
      description: serviceDesc.trim(),
      duration_mins: parseInt(serviceDuration, 10),
      price: parseFloat(servicePrice),
    };

    startTransition(async () => {
      let res;
      if (editingService) {
        // Edit action
        res = await manageService("edit", { ...payload, id: editingService.id, is_active: editingService.is_active });
      } else {
        // Add action
        res = await manageService("add", payload);
      }

      if (res.success) {
        setServicesFeedback({ type: "success", text: res.message });
        setServiceName("");
        setServiceDesc("");
        setServiceDuration(30);
        setServicePrice(0);
        setEditingService(null);
        loadConfig();
      } else {
        setServicesFeedback({ type: "error", text: res.error });
      }
    });
  };

  // Delete service soft-delete
  const handleDeleteService = (id) => {
    if (!confirm("คุณต้องการลบบริการทำฟันรายการนี้ใช่หรือไม่? (การลบจะยังคงประวัติการจองเก่าในระบบไว้)")) return;

    startTransition(async () => {
      const res = await manageService("delete", { id });
      if (res.success) {
        setServicesFeedback({ type: "success", text: res.message });
        loadConfig();
      } else {
        setServicesFeedback({ type: "error", text: res.error });
      }
    });
  };

  const handleEditClick = (service) => {
    setEditingService(service);
    setServiceName(service.name);
    setServiceDesc(service.description);
    setServiceDuration(service.duration_mins);
    setServicePrice(parseFloat(service.price));
    setServicesFeedback(null);
  };

  const cancelEdit = () => {
    setEditingService(null);
    setServiceName("");
    setServiceDesc("");
    setServiceDuration(30);
    setServicePrice(0);
    setServicesFeedback(null);
  };

  const weekdays = [
    { label: "อาทิตย์ (Sun)", value: 0 },
    { label: "จันทร์ (Mon)", value: 1 },
    { label: "อังคาร (Tue)", value: 2 },
    { label: "พุธ (Wed)", value: 3 },
    { label: "พฤหัสฯ (Thu)", value: 4 },
    { label: "ศุกร์ (Fri)", value: 5 },
    { label: "เสาร์ (Sat)", value: 6 },
  ];

  return (
    <div className="space-y-10 max-w-5xl">
      <div>
        <h1 className="text-3xl font-extrabold text-slate-800">ตั้งค่าบริการและเวลาทำการ</h1>
        <p className="text-sm text-slate-500 mt-1">ตั้งค่ายึดหยุ่นตามความสะดวกของคลินิก เช่น เวลาเปิดปิด, จำนวนคิวที่รับได้ในแต่ละชั่วโมง, และจัดการรายการรักษาทำฟัน</p>
      </div>

      {loading ? (
        <div className="flex justify-center items-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-teal-500 border-t-transparent"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT COLUMN: System Config Form (5 cols) */}
          <div className="lg:col-span-5 bg-white border border-slate-100 p-6 rounded-2xl shadow-sm space-y-6">
            <h2 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-1.5">
              ⚙️ ตั้งค่าระบบจองและคิว
            </h2>

            <form onSubmit={handleSettingsSubmit} className="space-y-5">
              {/* Working Hours */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">เวลาเปิดคลินิก</label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">เวลาปิดคลินิก</label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white"
                  />
                </div>
              </div>

              {/* Slot Settings */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">ระยะเวลาต่อรอบ (นาที)</label>
                  <select
                    value={slotDuration}
                    onChange={(e) => setSlotDuration(parseInt(e.target.value, 10))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white"
                  >
                    <option value={30}>30 นาที</option>
                    <option value={60}>60 นาที (1 ชม.)</option>
                    <option value={120}>120 นาที (2 ชม.)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">คิวสูงสุดต่อ 1 รอบเวลา</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={maxCapacity}
                    onChange={(e) => setMaxCapacity(parseInt(e.target.value, 10))}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white"
                  />
                </div>
              </div>

              {/* Default Closed Days */}
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">วันหยุดประจำสัปดาห์ (ปิดจองคิว)</label>
                <div className="space-y-2 border border-slate-100 rounded-xl p-3.5 bg-slate-50/50">
                  {weekdays.map((day) => (
                    <label key={day.value} className="flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={defaultClosedDays.includes(day.value)}
                        onChange={() => handleDayCheckboxChange(day.value)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      {day.label}
                    </label>
                  ))}
                </div>
              </div>

              {settingsFeedback && (
                <div className={`p-3 rounded-xl text-xs font-semibold ${
                  settingsFeedback.type === "success" 
                    ? "bg-emerald-50 border border-emerald-100 text-emerald-600" 
                    : "bg-rose-50 border border-rose-100 text-rose-600"
                }`}>
                  {settingsFeedback.type === "success" ? "✔️" : "❌"} {settingsFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={isPending}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-400 text-white font-bold rounded-xl text-xs shadow transition-colors flex items-center justify-center gap-1.5"
              >
                {isPending && <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>}
                บันทึกการตั้งค่าระบบ
              </button>
            </form>
          </div>

          {/* RIGHT COLUMN: Services Manager & CRUD (7 cols) */}
          <div className="lg:col-span-7 space-y-6">
            
            {/* Form to Add/Edit Services */}
            <div className="bg-white border border-slate-100 p-6 rounded-2xl shadow-sm">
              <h2 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-1.5">
                {editingService ? "✏️ แก้ไขข้อมูลบริการ" : "➕ เพิ่มบริการทำฟันใหม่"}
              </h2>

              <form onSubmit={handleServiceSubmit} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">ชื่อบริการ *</label>
                    <input
                      type="text"
                      required
                      placeholder="เช่น ขูดหินปูนเพื่อเหงือกและฟันที่ดี"
                      value={serviceName}
                      onChange={(e) => setServiceName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">ระยะเวลาโดยประมาณ (นาที)</label>
                    <input
                      type="number"
                      required
                      min={10}
                      max={240}
                      value={serviceDuration}
                      onChange={(e) => setServiceDuration(parseInt(e.target.value, 10))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">ราคาค่ารักษา (บาท) *</label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={servicePrice}
                      onChange={(e) => setServicePrice(parseFloat(e.target.value))}
                      className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">รายละเอียดบริการ</label>
                  <textarea
                    placeholder="อธิบายรายละเอียดขั้นตอนการรับบริการสั้นๆ เพื่อให้คนไข้อ่านเข้าใจง่าย..."
                    value={serviceDesc}
                    onChange={(e) => setServiceDesc(e.target.value)}
                    rows={2.5}
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 text-sm bg-white"
                  />
                </div>

                {servicesFeedback && (
                  <div className={`p-3 rounded-xl text-xs font-semibold ${
                    servicesFeedback.type === "success" 
                      ? "bg-emerald-50 border border-emerald-100 text-emerald-600" 
                      : "bg-rose-50 border border-rose-100 text-rose-600"
                  }`}>
                    {servicesFeedback.type === "success" ? "✔️" : "❌"} {servicesFeedback.text}
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  {editingService && (
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs transition-colors"
                    >
                      ยกเลิกแก้ไข
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={isPending}
                    className="px-5 py-2.5 bg-teal-500 hover:bg-teal-600 disabled:bg-teal-300 text-white font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5"
                  >
                    {isPending && <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>}
                    {editingService ? "บันทึกการแก้ไข" : "เพิ่มบริการทำฟัน"}
                  </button>
                </div>
              </form>
            </div>

            {/* List of Dental Services */}
            <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
              <div className="px-6 py-4.5 border-b border-slate-100 bg-slate-50/50">
                <h2 className="text-base font-bold text-slate-800">รายการบริการทันตกรรมทั้งหมด ({services.length})</h2>
              </div>

              {services.length === 0 ? (
                <div className="p-8 text-center text-slate-400 font-medium text-sm">
                  ไม่มีบริการทำฟันที่เปิดใช้งาน
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {services.map((service) => (
                    <div key={service.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50/30 transition-colors">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-slate-800 text-sm leading-tight">{service.name}</h3>
                          {!service.is_active && (
                            <span className="bg-rose-100 text-rose-800 text-[9px] font-bold px-1.5 py-0.5 rounded">ปิดบริการ</span>
                          )}
                        </div>
                        <p className="text-slate-500 text-xs leading-normal">{service.description || "ไม่มีรายละเอียด"}</p>
                        <div className="text-[10px] text-slate-400 font-bold flex gap-4">
                          <span>⏱️ {service.duration_mins} นาที</span>
                          <span className="text-teal-600">💰 ฿{parseFloat(service.price).toLocaleString()}</span>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-1.5">
                        <button
                          onClick={() => handleEditClick(service)}
                          className="px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px] rounded-lg transition-colors"
                        >
                          แก้ไข
                        </button>
                        <button
                          onClick={() => handleDeleteService(service.id)}
                          className="px-2 py-1 bg-rose-500 hover:bg-rose-600 text-white font-bold text-[10px] rounded-lg transition-colors"
                        >
                          ลบออก
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

        </div>
      )}
    </div>
  );
}
