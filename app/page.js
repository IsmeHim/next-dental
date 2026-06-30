"use client";

import React, { useState, useEffect, useTransition } from "react";
import { getBookingConfig, createBooking, searchBookings, getBookedSlotsForDate } from "./actions";

const getServiceIcon = (serviceName) => {
  if (serviceName.includes("ตรวจ")) {
    return (
      <svg className="w-6 h-6 text-teal-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
    );
  }
  if (serviceName.includes("ขูดหินปูน")) {
    return (
      <svg className="w-6 h-6 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
      </svg>
    );
  }
  if (serviceName.includes("อุดฟัน")) {
    return (
      <svg className="w-6 h-6 text-sky-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
      </svg>
    );
  }
  if (serviceName.includes("ถอนฟัน")) {
    return (
      <svg className="w-6 h-6 text-rose-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
      </svg>
    );
  }
  if (serviceName.includes("ผ่าฟันคุด")) {
    return (
      <svg className="w-6 h-6 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
      </svg>
    );
  }
  return (
    <svg className="w-6 h-6 text-teal-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
    </svg>
  );
};

export default function Home() {
  const [activeTab, setActiveTab] = useState("booking"); // booking | status
  const [config, setConfig] = useState(null);
  const [loadingConfig, setLoadingConfig] = useState(true);

  // Booking Form State
  const [selectedService, setSelectedService] = useState("");
  const [bookingDate, setBookingDate] = useState("");
  const [bookingTime, setBookingTime] = useState("");
  const [timeSlots, setTimeSlots] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [prefix, setPrefix] = useState("นาย");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [citizenId, setCitizenId] = useState("");
  const [phonePrimary, setPhonePrimary] = useState("");
  const [phoneSecondary, setPhoneSecondary] = useState("");
  const [lineId, setLineId] = useState("");

  // Status Check State
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [isSearching, setIsSearching] = useState(false);

  // Form submission feedback
  const [submitMessage, setSubmitMessage] = useState(null);
  const [submitError, setSubmitError] = useState(null);
  const [isPending, startTransition] = useTransition();

  // Load configuration on mount
  useEffect(() => {
    async function loadConfig() {
      const result = await getBookingConfig();
      if (result.success) {
        setConfig(result);
      } else {
        console.error(result.error);
      }
      setLoadingConfig(false);
    }
    loadConfig();
  }, []);

  // Update time slots when date changes
  useEffect(() => {
    if (!bookingDate || !config) return;

    async function loadSlots() {
      setLoadingSlots(true);
      setTimeSlots([]);
      setBookingTime("");
      
      try {
        const { settings, holidays } = config;
        
        // 1. Check if selected date is custom holiday
        const isHoliday = holidays.some(h => h.holiday_date === bookingDate);
        if (isHoliday) {
          setTimeSlots([]);
          setLoadingSlots(false);
          return;
        }

        // 2. Check if selected date is default closed day
        const dateObj = new Date(bookingDate);
        const dayOfWeek = dateObj.getDay();
        if (settings.default_closed_days.includes(dayOfWeek)) {
          setTimeSlots([]);
          setLoadingSlots(false);
          return;
        }

        // 3. Generate slots & fetch booked slots count
        const startHour = parseInt(settings.clinic_start_time.split(":")[0], 10);
        const endHour = parseInt(settings.clinic_end_time.split(":")[0], 10);
        const interval = settings.slot_duration_mins;
        
        const res = await getBookedSlotsForDate(bookingDate);
        const bookedMap = {};
        if (res.success && res.slots) {
          res.slots.forEach(slot => {
            const timeStr = slot.booking_time.substring(0, 5); // "13:00:00" -> "13:00"
            bookedMap[timeStr] = slot.count;
          });
        }

        const generatedSlots = [];
        let currentHour = startHour;
        let currentMin = 0;

        while (currentHour < endHour || (currentHour === endHour && currentMin === 0)) {
          const timeString = `${String(currentHour).padStart(2, '0')}:${String(currentMin).padStart(2, '0')}`;
          
          // Don't show the exact closing boundary if it leaves no time
          if (currentHour === endHour && currentMin === 0) {
            break;
          }

          const bookedCount = bookedMap[timeString] || 0;
          const maxCapacity = settings.max_bookings_per_slot;
          const availableCount = Math.max(0, maxCapacity - bookedCount);

          generatedSlots.push({
            time: timeString,
            booked: bookedCount,
            available: availableCount,
            total: maxCapacity,
            isFull: availableCount === 0
          });

          // Add interval minutes
          currentMin += interval;
          if (currentMin >= 60) {
            currentHour += Math.floor(currentMin / 60);
            currentMin = currentMin % 60;
          }
        }

        setTimeSlots(generatedSlots);
      } catch (error) {
        console.error("Error generating time slots:", error);
      } finally {
        setLoadingSlots(false);
      }
    }

    loadSlots();
  }, [bookingDate, config]);

  // Handle Booking Submit
  const handleBookingSubmit = (e) => {
    e.preventDefault();
    setSubmitMessage(null);
    setSubmitError(null);

    if (!selectedService) {
      setSubmitError("กรุณาเลือกบริการก่อนจองคิว");
      return;
    }
    if (!bookingDate) {
      setSubmitError("กรุณาเลือกวันที่ต้องการจองคิว");
      return;
    }
    if (!bookingTime) {
      setSubmitError("กรุณาเลือกเวลาจองคิว");
      return;
    }

    const payload = {
      service_id: selectedService,
      booking_date: bookingDate,
      booking_time: bookingTime,
      prefix,
      first_name: firstName,
      last_name: lastName,
      citizen_id: citizenId,
      phone_primary: phonePrimary,
      phone_secondary: phoneSecondary,
      line_id: lineId
    };

    startTransition(async () => {
      const response = await createBooking(payload);
      if (response.success) {
        setSubmitMessage({
          title: "จองคิวฟันสำเร็จ!",
          body: response.message,
          id: response.bookingId,
          date: bookingDate,
          time: bookingTime,
          service: config.services.find(s => s.id === parseInt(selectedService, 10))?.name
        });
        // Clear Form on success
        setSelectedService("");
        setBookingDate("");
        setBookingTime("");
        setFirstName("");
        setLastName("");
        setCitizenId("");
        setPhonePrimary("");
        setPhoneSecondary("");
        setLineId("");
      } else {
        setSubmitError(response.error);
      }
    });
  };

  // Handle Search Submit
  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setSearchResults(null);
    try {
      const response = await searchBookings(searchQuery);
      if (response.success) {
        setSearchResults(response.bookings);
      } else {
        setSearchResults([]);
      }
    } catch (error) {
      console.error(error);
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  // Helper: check if a date string is closed or holiday
  const isDateDisabled = (dateStr) => {
    if (!config) return false;
    const dateObj = new Date(dateStr);
    const dayOfWeek = dateObj.getDay();
    
    // Check if it is a default closed day
    if (config.settings.default_closed_days.includes(dayOfWeek)) {
      return true;
    }

    // Check if it is a holiday
    return config.holidays.some(h => h.holiday_date === dateStr);
  };

  // Get date limits (today up to 3 months ahead)
  const getMinDate = () => {
    return new Date().toISOString().split("T")[0];
  };

  const getMaxDate = () => {
    const d = new Date();
    d.setMonth(d.getMonth() + 3);
    return d.toISOString().split("T")[0];
  };

  return (
    <div className="flex-1 bg-gradient-to-br from-slate-50 via-teal-50/20 to-indigo-50/10 min-h-screen py-10 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto">
        {/* Header Section */}
        <header className="text-center mb-10">
          <div className="inline-flex items-center justify-center p-3 bg-teal-500 rounded-2xl shadow-lg shadow-teal-500/20 text-white mb-4 animate-bounce">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-10 w-10" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222" />
            </svg>
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-800 sm:text-5xl">
            Next-Dental Clinic
          </h1>
          <p className="mt-2 text-lg text-slate-500 font-medium">
            ระบบจองคิวทำฟันออนไลน์ ง่าย รวดเร็ว ปลอดภัย
          </p>
          <div className="mt-2 text-xs font-semibold text-teal-600 bg-teal-50 inline-block px-3 py-1 rounded-full border border-teal-200">
            เปิดให้บริการ 09:00 - 17:00 น. (หยุดเสาร์-อาทิตย์)
          </div>
        </header>

        {/* Tab Selection */}
        <div className="flex justify-center p-1 bg-slate-200/60 backdrop-blur rounded-xl max-w-sm mx-auto mb-8">
          <button
            onClick={() => { setActiveTab("booking"); setSubmitMessage(null); }}
            className={`flex-1 py-3 text-sm font-semibold rounded-lg transition-all duration-300 ${
              activeTab === "booking"
                ? "bg-white text-teal-600 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            จองคิวรักษาฟัน
          </button>
          <button
            onClick={() => { setActiveTab("status"); setSearchResults(null); }}
            className={`flex-1 py-3 text-sm font-semibold rounded-lg transition-all duration-300 ${
              activeTab === "status"
                ? "bg-white text-teal-600 shadow-sm"
                : "text-slate-500 hover:text-slate-800"
            }`}
          >
            ตรวจสอบสถานะคิว
          </button>
        </div>

        {/* Main Body Card */}
        <div className="bg-white/80 backdrop-blur-md border border-slate-100 rounded-3xl shadow-xl p-6 sm:p-10 transition-all duration-300">
          
          {loadingConfig ? (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="animate-spin rounded-full h-12 w-12 border-4 border-teal-500 border-t-transparent"></div>
              <p className="mt-4 text-slate-500 text-sm font-medium">กำลังโหลดข้อมูลระบบ...</p>
            </div>
          ) : activeTab === "booking" ? (
            /* ================== BOOKING FORM ================== */
            <div>
              {submitMessage ? (
                <div className="text-center py-8 px-4 bg-teal-50/50 border border-teal-100 rounded-2xl animate-fade-in">
                  <div className="inline-flex items-center justify-center p-3 bg-emerald-500 rounded-full text-white mb-4 shadow-lg shadow-emerald-500/20">
                    <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                  <h3 className="text-2xl font-bold text-slate-800">{submitMessage.title}</h3>
                  <p className="mt-2 text-slate-600 max-w-md mx-auto">{submitMessage.body}</p>
                  
                  {/* Queue Details Card */}
                  <div className="mt-6 max-w-sm mx-auto bg-white border border-slate-100 rounded-xl p-4 shadow-sm text-left">
                    <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">รหัสอ้างอิงการจอง #{submitMessage.id}</div>
                    <div className="mt-3 grid grid-cols-2 gap-2 text-sm text-slate-700">
                      <span className="font-medium text-slate-400">บริการ:</span>
                      <span className="font-semibold text-slate-800 text-right">{submitMessage.service}</span>
                      
                      <span className="font-medium text-slate-400">วันที่จอง:</span>
                      <span className="font-semibold text-slate-800 text-right">
                        {new Date(submitMessage.date).toLocaleDateString('th-TH', { dateStyle: 'long' })}
                      </span>
                      
                      <span className="font-medium text-slate-400">เวลา:</span>
                      <span className="font-semibold text-teal-600 text-right">{submitMessage.time.substring(0, 5)} น.</span>
                    </div>
                  </div>

                  <button
                    onClick={() => setSubmitMessage(null)}
                    className="mt-8 px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-xl text-sm transition-all duration-200"
                  >
                    ทำรายการใหม่
                  </button>
                </div>
              ) : (
                <form onSubmit={handleBookingSubmit} className="space-y-8">
                  {/* Step 1: Services Grid */}
                  <div>
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-4">
                      <span className="flex items-center justify-center w-7 h-7 bg-teal-500 text-white rounded-full text-sm font-extrabold">1</span>
                      เลือกบริการที่ต้องการรับการรักษา *
                    </h2>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {config.services.map((service) => (
                        <div
                          key={service.id}
                          onClick={() => setSelectedService(String(service.id))}
                          className={`relative border p-5 rounded-2xl cursor-pointer transition-all duration-200 hover:shadow-md flex items-start gap-4 ${
                            selectedService === String(service.id)
                              ? "border-teal-500 bg-teal-50/40 shadow-sm"
                              : "border-slate-100 hover:border-slate-200 bg-white"
                          }`}
                        >
                          {/* Service Icon */}
                          <div className={`p-3 rounded-xl shrink-0 ${
                            selectedService === String(service.id) ? "bg-teal-100" : "bg-slate-50"
                          }`}>
                            {getServiceIcon(service.name)}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-start gap-2">
                              <h3 className="font-bold text-slate-800 text-base">{service.name}</h3>
                              <span className="shrink-0 bg-teal-100 text-teal-800 text-xs px-2.5 py-1 rounded-full font-bold">
                                ฿{parseFloat(service.price).toLocaleString()}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-500 text-xs line-clamp-2 leading-relaxed">{service.description}</p>
                            <div className="mt-3 flex items-center text-[11px] font-semibold text-slate-400">
                              <svg className="w-3.5 h-3.5 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              ใช้เวลาประมาณ {service.duration_mins} นาที
                            </div>
                          </div>

                          {selectedService === String(service.id) && (
                            <div className="absolute top-2 right-2 flex items-center justify-center w-5 h-5 bg-teal-500 text-white rounded-full">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                              </svg>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Step 2: Date and Time Picker */}
                  <div className="border-t border-slate-100 pt-8">
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-4">
                      <span className="flex items-center justify-center w-7 h-7 bg-teal-500 text-white rounded-full text-sm font-extrabold">2</span>
                      เลือกวันและเวลาที่สะดวกนัดหมาย *
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {/* Date input */}
                      <div className="md:col-span-1">
                        <label className="block text-sm font-semibold text-slate-600 mb-2">เลือกวันที่</label>
                        <input
                          type="date"
                          min={getMinDate()}
                          max={getMaxDate()}
                          value={bookingDate}
                          onChange={(e) => setBookingDate(e.target.value)}
                          className="w-full px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white placeholder-slate-400"
                        />
                        {bookingDate && isDateDisabled(bookingDate) && (
                          <p className="mt-2 text-rose-500 text-xs font-semibold">
                            ⚠️ เป็นวันหยุดของทางคลินิก กรุณาเลือกวันอื่น
                          </p>
                        )}
                        <p className="mt-2 text-[11px] text-slate-400 leading-normal">
                          * สามารถทำการจองล่วงหน้าได้ไม่เกิน 3 เดือน
                        </p>
                      </div>

                      {/* Time slot picker */}
                      <div className="md:col-span-2">
                        <label className="block text-sm font-semibold text-slate-600 mb-2">เลือกเวลาที่ต้องการจองคิว</label>
                        
                        {!bookingDate ? (
                          <div className="flex items-center justify-center h-28 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                            <p className="text-slate-400 text-xs font-medium">กรุณาเลือกวันที่ก่อนเพื่อแสดงเวลาที่ว่าง</p>
                          </div>
                        ) : isDateDisabled(bookingDate) ? (
                          <div className="flex items-center justify-center h-28 border border-rose-100 rounded-2xl bg-rose-50/20">
                            <p className="text-rose-500 text-xs font-semibold">คลินิกปิดให้บริการในวันที่เลือก</p>
                          </div>
                        ) : loadingSlots ? (
                          <div className="flex items-center justify-center h-28">
                            <div className="animate-spin rounded-full h-6 w-6 border-2 border-teal-500 border-t-transparent"></div>
                          </div>
                        ) : timeSlots.length === 0 ? (
                          <div className="flex items-center justify-center h-28 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                            <p className="text-slate-400 text-xs font-medium">ไม่มีรอบเวลาให้บริการในวันนี้</p>
                          </div>
                        ) : (
                          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                            {timeSlots.map((slot) => (
                              <button
                                key={slot.time}
                                type="button"
                                disabled={slot.isFull}
                                onClick={() => setBookingTime(slot.time)}
                                className={`py-2 px-3 rounded-xl border text-center transition-all duration-150 ${
                                  slot.isFull
                                    ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed text-[11px]"
                                    : bookingTime === slot.time
                                    ? "bg-teal-500 border-teal-500 text-white font-bold"
                                    : "bg-white border-slate-200 hover:border-teal-500 text-slate-700 hover:bg-teal-50/20"
                                }`}
                              >
                                <div className="text-sm font-semibold">{slot.time}</div>
                                <div className={`text-[10px] mt-0.5 ${
                                  bookingTime === slot.time 
                                    ? "text-teal-100" 
                                    : slot.isFull 
                                    ? "text-slate-400" 
                                    : "text-slate-400"
                                }`}>
                                  {slot.isFull ? "เต็มแล้ว" : `ว่าง ${slot.available}/${slot.total}`}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Step 3: Patient Information Form */}
                  <div className="border-t border-slate-100 pt-8">
                    <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2 mb-4">
                      <span className="flex items-center justify-center w-7 h-7 bg-teal-500 text-white rounded-full text-sm font-extrabold">3</span>
                      กรอกข้อมูลส่วนบุคคลผู้รับบริการ
                    </h2>

                    <div className="space-y-4">
                      {/* Name inputs */}
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">คำนำหน้า *</label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.121 17.804A13.937 13.937 0 0112 16c2.5 0 4.847.655 6.879 1.804M15 10a3 3 0 11-6 0 3 3 0 016 0zm6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                            </div>
                            <select
                              value={prefix}
                              onChange={(e) => setPrefix(e.target.value)}
                              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white"
                            >
                              <option value="นาย">นาย</option>
                              <option value="นาง">นาง</option>
                              <option value="นางสาว">นางสาว</option>
                              <option value="เด็กชาย">เด็กชาย</option>
                              <option value="เด็กหญิง">เด็กหญิง</option>
                            </select>
                          </div>
                        </div>
                        <div className="sm:col-span-1.5">
                          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">ชื่อจริง *</label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                              </svg>
                            </div>
                            <input
                              type="text"
                              required
                              placeholder="เช่น สมชาย"
                              value={firstName}
                              onChange={(e) => setFirstName(e.target.value)}
                              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white placeholder-slate-400"
                            />
                          </div>
                        </div>
                        <div className="sm:col-span-1.5">
                          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">นามสกุล *</label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                              </svg>
                            </div>
                            <input
                              type="text"
                              required
                              placeholder="เช่น ใจดี"
                              value={lastName}
                              onChange={(e) => setLastName(e.target.value)}
                              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white placeholder-slate-400"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Citizen ID & Mobile Numbers */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">หมายเลขบัตรประชาชน * (13 หลัก)</label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
                              </svg>
                            </div>
                            <input
                              type="text"
                              maxLength={13}
                              required
                              placeholder="กรอกหมายเลขบัตรประชาชน 13 หลัก"
                              value={citizenId}
                              onChange={(e) => setCitizenId(e.target.value.replace(/\D/g, ""))}
                              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white placeholder-slate-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">เบอร์โทรศัพท์มือถือหลัก *</label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.94.725l.548 2.2a1 1 0 01-.321.988l-1.305.98a10.582 10.582 0 004.872 4.872l.98-1.305a1 1 0 01.988-.321l2.2.548a1 1 0 01.725.94V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                              </svg>
                            </div>
                            <input
                              type="text"
                              maxLength={10}
                              required
                              placeholder="เช่น 0891234567"
                              value={phonePrimary}
                              onChange={(e) => setPhonePrimary(e.target.value.replace(/\D/g, ""))}
                              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white placeholder-slate-400"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Backup Phone & Line ID */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">เบอร์โทรศัพท์มือถือสำรอง (ถ้ามี)</label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.94.725l.548 2.2a1 1 0 01-.321.988l-1.305.98a10.582 10.582 0 004.872 4.872l.98-1.305a1 1 0 01.988-.321l2.2.548a1 1 0 01.725.94V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                              </svg>
                            </div>
                            <input
                              type="text"
                              maxLength={10}
                              placeholder="เช่น 0812345678"
                              value={phoneSecondary}
                              onChange={(e) => setPhoneSecondary(e.target.value.replace(/\D/g, ""))}
                              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white placeholder-slate-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Line ID (ถ้ามี)</label>
                          <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                              <svg className="w-4 h-4 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                              </svg>
                            </div>
                            <input
                              type="text"
                              placeholder="กรอก Line ID เพื่อใช้รับข้อมูลแจ้งเตือน"
                              value={lineId}
                              onChange={(e) => setLineId(e.target.value)}
                              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white placeholder-slate-400"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {submitError && (
                    <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl text-rose-600 text-sm font-medium">
                      ❌ {submitError}
                    </div>
                  )}

                  {/* Submission Buttons */}
                  <div className="border-t border-slate-100 pt-8 flex justify-end">
                    <button
                      type="submit"
                      disabled={isPending}
                      className="px-8 py-4 bg-gradient-to-r from-teal-500 to-indigo-600 hover:from-teal-600 hover:to-indigo-700 text-white font-bold rounded-2xl shadow-lg shadow-teal-500/20 hover:shadow-teal-500/35 transition-all duration-300 disabled:opacity-75 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      {isPending ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                          กำลังส่งข้อมูล...
                        </>
                      ) : (
                        "ส่งคำขอจองคิวออนไลน์"
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            /* ================== SEARCH QUEUE STATUS ================== */
            <div>
              <h2 className="text-xl font-bold text-slate-800 mb-4">
                🔍 ค้นหาและติดตามสถานะคิวการจองของคุณ
              </h2>
              <p className="text-sm text-slate-500 mb-6">
                กรอกหมายเลขบัตรประชาชน 13 หลัก หรือหมายเลขโทรศัพท์มือถือหลักที่ใช้ในการจองเพื่อดูรายละเอียดการจัดคิวของคุณ
              </p>

              <form onSubmit={handleSearchSubmit} className="flex gap-2 max-w-lg mb-8">
                <input
                  type="text"
                  required
                  placeholder="กรอกหมายเลขบัตรประชาชน หรือเบอร์โทรศัพท์"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="flex-1 px-4 py-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm text-slate-800 bg-white placeholder-slate-400"
                />
                <button
                  type="submit"
                  disabled={isSearching}
                  className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-xl text-sm transition-all duration-200 flex items-center justify-center shrink-0 min-w-[80px]"
                >
                  {isSearching ? (
                    <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                  ) : (
                    "ค้นหา"
                  )}
                </button>
              </form>

              {searchResults !== null && (
                <div className="space-y-4">
                  {searchResults.length === 0 ? (
                    <div className="text-center py-10 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                      <p className="text-slate-400 text-sm font-medium">ไม่พบข้อมูลการจองภายใต้รหัสหรือเบอร์โทรศัพท์ที่ระบุ</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <h3 className="font-bold text-slate-700 text-sm uppercase tracking-wider">พบข้อมูลการจอง {searchResults.length} รายการ</h3>
                      
                      <div className="grid grid-cols-1 gap-4">
                        {searchResults.map((booking) => (
                          <div key={booking.id} className="border border-slate-100 bg-white p-5 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-800 text-base">{booking.service_name}</span>
                                <span className="text-[11px] text-slate-400 font-bold bg-slate-100 px-2 py-0.5 rounded">#{booking.id}</span>
                              </div>
                              <div className="text-xs font-semibold text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
                                <span className="flex items-center">
                                  📅 {new Date(booking.booking_date).toLocaleDateString('th-TH', { dateStyle: 'medium' })}
                                </span>
                                <span className="flex items-center">
                                  ⏰ {booking.booking_time.substring(0, 5)} น.
                                </span>
                                <span className="flex items-center text-teal-600 font-bold">
                                  ฿{parseFloat(booking.service_price || "0").toLocaleString()}
                                </span>
                              </div>
                              <div className="text-xs text-slate-400">
                                ผู้จอง: {booking.prefix}{booking.first_name} {booking.last_name} | ส่งจองเมื่อ {booking.created_at}
                              </div>
                            </div>
                            
                            {/* Status Badges */}
                            <div className="shrink-0 flex items-center">
                              {booking.status === "pending" && (
                                <span className="bg-amber-50 text-amber-600 border border-amber-200/50 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-ping"></span>
                                  รอเจ้าหน้าที่ยืนยัน
                                </span>
                              )}
                              {booking.status === "confirmed" && (
                                <span className="bg-sky-50 text-sky-600 border border-sky-200/50 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 bg-sky-500 rounded-full"></span>
                                  ยืนยันแล้ว / รอนัด
                                </span>
                              )}
                              {booking.status === "completed" && (
                                <span className="bg-emerald-50 text-emerald-600 border border-emerald-200/50 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full"></span>
                                  รับบริการเสร็จสิ้น
                                </span>
                              )}
                              {booking.status === "cancelled" && (
                                <span className="bg-rose-50 text-rose-600 border border-rose-200/50 text-xs font-bold px-3 py-1.5 rounded-full flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 bg-rose-500 rounded-full"></span>
                                  ยกเลิกแล้ว
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Footer info link */}
        <footer className="text-center mt-12 text-xs text-slate-400">
          <p>© 2026 Next-Dental Clinic. All rights reserved.</p>
          <a href="/admin" className="mt-2 inline-block text-teal-600 hover:text-teal-800 font-semibold hover:underline transition-colors duration-200">
            ระบบจัดการหลังบ้าน (ผู้ดูแลระบบ) →
          </a>
        </footer>
      </div>
    </div>
  );
}
