"use client";

import React, { useState, useEffect, useTransition } from "react";
import { getBookingConfig, addHoliday, deleteHoliday } from "../../actions";

export default function HolidaysManager() {
  const [holidays, setHolidays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isPending, startTransition] = useTransition();

  // Form states
  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Fetch holidays
  const fetchHolidays = async () => {
    setLoading(true);
    const res = await getBookingConfig();
    if (res.success) {
      setHolidays(res.holidays);
    } else {
      console.error(res.error);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchHolidays();
  }, []);

  // Handle Add Holiday Submit
  const handleAddSubmit = (e) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!date || !name.trim()) {
      setError("กรุณากรอกวันที่หยุดและสาเหตุวันหยุด");
      return;
    }

    startTransition(async () => {
      const res = await addHoliday(date, name.trim());
      if (res.success) {
        setSuccess(res.message);
        setDate("");
        setName("");
        fetchHolidays();
      } else {
        setError(res.error);
      }
    });
  };

  // Handle Delete Holiday
  const handleDelete = (id) => {
    if (!confirm("คุณต้องการยกเลิกการปิดปรับปรุง (ลบวันหยุดนี้) ใช่หรือไม่?")) return;

    startTransition(async () => {
      const res = await deleteHoliday(id);
      if (res.success) {
        setSuccess(res.message);
        fetchHolidays();
      } else {
        setError(res.error);
      }
    });
  };

  return (
    <div className="max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-slate-800">จัดการวันหยุดของคลินิก</h1>
        <p className="text-sm text-slate-500 mt-1">กำหนดวันหยุดเทศกาลหรือวันหยุดกรณีพิเศษเพิ่มเติม เพื่อปิดไม่ให้คนไข้ทำรายการจองคิวฟันเข้ามาในวันดังกล่าว</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        
        {/* Left Side: Add Holiday Form */}
        <div className="md:col-span-1">
          <div className="bg-white border border-slate-100 rounded-2xl p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-800 mb-4">➕ เพิ่มวันหยุดเพิ่มเติม</h2>
            
            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">ระบุวันที่หยุด</label>
                <input
                  type="date"
                  required
                  min={new Date().toISOString().split("T")[0]}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">ระบุเหตุผล/ชื่อวันหยุด</label>
                <input
                  type="text"
                  required
                  placeholder="เช่น วันหยุดชดเชยสงกรานต์"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-sm bg-white"
                />
              </div>

              {error && (
                <div className="p-3 bg-rose-50 border border-rose-100 text-rose-600 rounded-xl text-xs font-semibold">
                  ❌ {error}
                </div>
              )}

              {success && (
                <div className="p-3 bg-emerald-50 border border-emerald-100 text-emerald-600 rounded-xl text-xs font-semibold">
                  ✔️ {success}
                </div>
              )}

              <button
                type="submit"
                disabled={isPending}
                className="w-full py-3 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-400 text-white font-bold rounded-xl text-xs shadow transition-colors flex items-center justify-center gap-1.5"
              >
                {isPending && <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent"></div>}
                บันทึกวันหยุดเพิ่มเติม
              </button>
            </form>
          </div>
        </div>

        {/* Right Side: List of Holidays */}
        <div className="md:col-span-2">
          <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
            <div className="px-6 py-4.5 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
              <h2 className="text-base font-bold text-slate-800">วันหยุดที่ได้รับการบันทึกทั้งหมด</h2>
              <span className="bg-teal-100 text-teal-800 font-bold text-[10px] px-2 py-0.5 rounded">
                รวม {holidays.length} วัน
              </span>
            </div>

            {loading ? (
              <div className="flex justify-center items-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-2 border-teal-500 border-t-transparent"></div>
              </div>
            ) : holidays.length === 0 ? (
              <div className="text-center py-20 text-slate-400 text-sm font-medium">
                🦷 ไม่มีข้อมูลวันหยุดพิเศษเพิ่มเติมในระบบ (ใช้เพียงวันเสาร์-อาทิตย์เป็นวันหยุดปกติ)
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100 text-xs font-bold text-slate-500 uppercase tracking-wider">
                      <th className="py-3 px-6">วันที่หยุด</th>
                      <th className="py-3 px-6">เหตุผล/ชื่อวันหยุด</th>
                      <th className="py-3 px-6 text-center">การจัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm text-slate-700 font-medium">
                    {holidays.map((h) => (
                      <tr key={h.id} className="hover:bg-slate-50/40 transition-colors">
                        <td className="py-3.5 px-6 font-bold text-slate-800">
                          {new Date(h.holiday_date).toLocaleDateString('th-TH', { dateStyle: 'medium' })}
                        </td>
                        <td className="py-3.5 px-6 text-slate-600 font-medium">
                          {h.name}
                        </td>
                        <td className="py-3.5 px-6">
                          <div className="flex justify-center">
                            <button
                              onClick={() => handleDelete(h.id)}
                              disabled={isPending}
                              className="px-2.5 py-1 bg-rose-500 hover:bg-rose-600 disabled:bg-rose-300 text-white font-bold text-xs rounded-lg transition-colors flex items-center gap-1 shadow-sm shadow-rose-500/10"
                            >
                              ลบออก
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
