"use server";

import { query, initDb } from "@/lib/db";
import { revalidatePath } from "next/cache";

// Cache indicator to initialize DB only once per server startup
let dbInitialized = false;

async function ensureDb() {
  if (!dbInitialized) {
    await initDb();
    dbInitialized = true;
  }
}

// 1. Get Client-side booking configurations (services, holidays, settings)
export async function getBookingConfig() {
  await ensureDb();
  try {
    const services = await query("SELECT * FROM services WHERE is_active = TRUE ORDER BY id ASC");
    const holidays = await query("SELECT * FROM holidays ORDER BY holiday_date ASC");
    const settingsRaw = await query("SELECT * FROM settings");
    
    // Convert settings to a simple key-value object
    const settings = {};
    settingsRaw.forEach(row => {
      settings[row.setting_key] = row.setting_value;
    });

    return {
      success: true,
      services,
      holidays: holidays.map(h => ({
        id: h.id,
        holiday_date: h.holiday_date instanceof Date 
          ? h.holiday_date.toISOString().split('T')[0] 
          : h.holiday_date,
        name: h.name
      })),
      settings: {
        default_closed_days: JSON.parse(settings.default_closed_days || "[0, 6]"),
        clinic_start_time: settings.clinic_start_time || "09:00",
        clinic_end_time: settings.clinic_end_time || "17:00",
        slot_duration_mins: parseInt(settings.slot_duration_mins || "60", 10),
        max_bookings_per_slot: parseInt(settings.max_bookings_per_slot || "2", 10)
      }
    };
  } catch (error) {
    console.error("Error fetching booking config:", error);
    return { success: false, error: "ไม่สามารถดึงข้อมูลการตั้งค่าได้: " + error.message };
  }
}

// Helper to check if a slot is available
async function checkSlotAvailability(bookingDate, bookingTime, settings) {
  // 1. Check if date is a custom holiday
  const holidays = await query("SELECT COUNT(*) as count FROM holidays WHERE holiday_date = ?", [bookingDate]);
  if (holidays[0].count > 0) {
    return { available: false, reason: "วันดังกล่าวเป็นวันหยุดเทศกาล/วันหยุดคลินิก" };
  }

  // 2. Check if date falls on default closed days
  const dateObj = new Date(bookingDate);
  const dayOfWeek = dateObj.getDay(); // 0 is Sunday, 6 is Saturday
  if (settings.default_closed_days.includes(dayOfWeek)) {
    return { available: false, reason: "วันดังกล่าวเป็นวันหยุดประจำสัปดาห์ของคลินิก" };
  }

  // 3. Check capacity for this slot
  // Format the time as HH:MM:SS to match DB query just in case
  const formattedTime = bookingTime.length === 5 ? `${bookingTime}:00` : bookingTime;
  const bookingsCount = await query(
    "SELECT COUNT(*) as count FROM bookings WHERE booking_date = ? AND booking_time = ? AND status != 'cancelled'", 
    [bookingDate, formattedTime]
  );

  if (bookingsCount[0].count >= settings.max_bookings_per_slot) {
    return { available: false, reason: "คิวสำหรับเวลานี้เต็มแล้ว" };
  }

  return { available: true };
}

// 2. Create booking for client
export async function createBooking(data) {
  await ensureDb();
  try {
    const {
      service_id,
      booking_date,
      booking_time,
      prefix,
      first_name,
      last_name,
      citizen_id,
      phone_primary,
      phone_secondary,
      line_id
    } = data;

    // Validate required fields
    if (!service_id || !booking_date || !booking_time || !prefix || !first_name || !last_name || !citizen_id || !phone_primary) {
      return { success: false, error: "กรุณากรอกข้อมูลที่จำเป็น (*) ให้ครบถ้วน" };
    }

    // Validate Citizen ID (13 digits)
    if (!/^\d{13}$/.test(citizen_id)) {
      return { success: false, error: "หมายเลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก" };
    }

    // Validate Phone Number
    if (!/^\d{9,10}$/.test(phone_primary)) {
      return { success: false, error: "หมายเลขโทรศัพท์ไม่ถูกต้อง (ควรเป็นตัวเลข 9-10 หลัก)" };
    }

    // Fetch settings to check availability
    const configResult = await getBookingConfig();
    if (!configResult.success) {
      return { success: false, error: "ไม่สามารถดึงข้อมูลระบบได้" };
    }
    const { settings } = configResult;

    // Check slot availability
    const availability = await checkSlotAvailability(booking_date, booking_time, settings);
    if (!availability.available) {
      return { success: false, error: availability.reason };
    }

    // Insert booking
    const result = await query(
      `INSERT INTO bookings 
      (service_id, booking_date, booking_time, status, prefix, first_name, last_name, citizen_id, phone_primary, phone_secondary, line_id) 
      VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?)`,
      [
        parseInt(service_id, 10),
        booking_date,
        booking_time,
        prefix,
        first_name,
        last_name,
        citizen_id,
        phone_primary,
        phone_secondary || null,
        line_id || null
      ]
    );

    revalidatePath("/");
    revalidatePath("/admin");

    return { 
      success: true, 
      bookingId: result.insertId,
      message: "ส่งคำขอจองคิวสำเร็จแล้ว! กรุณารอเจ้าหน้าที่ยืนยันคิวผ่านทางโทรศัพท์" 
    };
  } catch (error) {
    console.error("Error creating booking:", error);
    return { success: false, error: "เกิดข้อผิดพลาดในการบันทึกการจอง: " + error.message };
  }
}

// 3. Search Bookings (for client to track status)
export async function searchBookings(searchQuery) {
  await ensureDb();
  try {
    if (!searchQuery || searchQuery.trim() === "") {
      return { success: false, error: "กรุณาระบุข้อมูลเพื่อใช้ค้นหา" };
    }

    const cleanQuery = searchQuery.trim();
    // Search by Citizen ID or Primary Phone
    const results = await query(
      `SELECT b.*, s.name as service_name, s.price as service_price 
       FROM bookings b 
       LEFT JOIN services s ON b.service_id = s.id 
       WHERE b.citizen_id = ? OR b.phone_primary = ? 
       ORDER BY b.booking_date DESC, b.booking_time DESC`,
      [cleanQuery, cleanQuery]
    );

    const formattedResults = results.map(b => ({
      ...b,
      booking_date: b.booking_date instanceof Date 
        ? b.booking_date.toISOString().split('T')[0] 
        : b.booking_date,
      created_at: b.created_at instanceof Date ? b.created_at.toLocaleString('th-TH') : b.created_at
    }));

    return { success: true, bookings: formattedResults };
  } catch (error) {
    console.error("Error searching bookings:", error);
    return { success: false, error: "เกิดข้อผิดพลาดในการค้นหาคิว: " + error.message };
  }
}

// 4. Admin: Get Dashboard Data (bookings, stats, and lists)
export async function adminGetDashboardData() {
  await ensureDb();
  try {
    // Stats: Bookings today, pending, total bookings, total services
    const todayStr = new Date().toISOString().split('T')[0];
    
    const todayCount = await query(
      "SELECT COUNT(*) as count FROM bookings WHERE booking_date = ? AND status != 'cancelled'", 
      [todayStr]
    );
    const pendingCount = await query("SELECT COUNT(*) as count FROM bookings WHERE status = 'pending'");
    const totalCount = await query("SELECT COUNT(*) as count FROM bookings");
    const activeServicesCount = await query("SELECT COUNT(*) as count FROM services WHERE is_active = TRUE");

    // All bookings list (joined with services)
    const bookingsList = await query(
      `SELECT b.*, s.name as service_name, s.price as service_price 
       FROM bookings b 
       LEFT JOIN services s ON b.service_id = s.id 
       ORDER BY b.booking_date DESC, b.booking_time DESC`
    );

    const formattedBookings = bookingsList.map(b => ({
      ...b,
      booking_date: b.booking_date instanceof Date 
        ? b.booking_date.toISOString().split('T')[0] 
        : b.booking_date,
      created_at: b.created_at instanceof Date ? b.created_at.toLocaleString('th-TH') : b.created_at
    }));

    return {
      success: true,
      stats: {
        todayBookings: todayCount[0].count,
        pendingBookings: pendingCount[0].count,
        totalBookings: totalCount[0].count,
        activeServices: activeServicesCount[0].count
      },
      bookings: formattedBookings
    };
  } catch (error) {
    console.error("Error fetching admin dashboard data:", error);
    return { success: false, error: "ไม่สามารถดึงข้อมูลระบบได้: " + error.message };
  }
}

// 5. Admin: Update Booking Status (confirm, cancel, complete)
export async function updateBookingStatus(bookingId, status) {
  await ensureDb();
  try {
    await query("UPDATE bookings SET status = ? WHERE id = ?", [status, bookingId]);
    revalidatePath("/");
    revalidatePath("/admin");
    return { success: true, message: `อัปเดตสถานะคิวเป็น "${status}" เรียบร้อยแล้ว` };
  } catch (error) {
    console.error("Error updating booking status:", error);
    return { success: false, error: "เกิดข้อผิดพลาดในการอัปเดตสถานะ: " + error.message };
  }
}

// 6. Admin: Reschedule booking
export async function rescheduleBooking(bookingId, newDate, newTime) {
  await ensureDb();
  try {
    // Fetch settings to check availability
    const configResult = await getBookingConfig();
    if (!configResult.success) {
      return { success: false, error: "ไม่สามารถดึงข้อมูลระบบได้" };
    }
    const { settings } = configResult;

    // Check slot availability
    const availability = await checkSlotAvailability(newDate, newTime, settings);
    if (!availability.available) {
      return { success: false, error: availability.reason };
    }

    await query("UPDATE bookings SET booking_date = ?, booking_time = ? WHERE id = ?", [
      newDate,
      newTime,
      bookingId
    ]);

    revalidatePath("/");
    revalidatePath("/admin");
    return { success: true, message: "เลื่อนวัน/เวลา นัดหมายเรียบร้อยแล้ว" };
  } catch (error) {
    console.error("Error rescheduling booking:", error);
    return { success: false, error: "เกิดข้อผิดพลาดในการเลื่อนนัดหมาย: " + error.message };
  }
}

// 7. Admin: Add Holiday
export async function addHoliday(date, name) {
  await ensureDb();
  try {
    if (!date || !name) {
      return { success: false, error: "กรุณากรอกข้อมูลวันที่และเหตุผลวันหยุด" };
    }
    await query("INSERT INTO holidays (holiday_date, name) VALUES (?, ?)", [date, name]);
    revalidatePath("/");
    revalidatePath("/admin/holidays");
    return { success: true, message: "เพิ่มวันหยุดสำเร็จ" };
  } catch (error) {
    console.error("Error adding holiday:", error);
    if (error.code === 'ER_DUP_ENTRY') {
      return { success: false, error: "วันที่นี้ได้รับการตั้งค่าเป็นวันหยุดไว้แล้ว" };
    }
    return { success: false, error: "เกิดข้อผิดพลาดในการบันทึกวันหยุด: " + error.message };
  }
}

// 8. Admin: Delete Holiday
export async function deleteHoliday(id) {
  await ensureDb();
  try {
    await query("DELETE FROM holidays WHERE id = ?", [id]);
    revalidatePath("/");
    revalidatePath("/admin/holidays");
    return { success: true, message: "ลบข้อมูลวันหยุดเรียบร้อยแล้ว" };
  } catch (error) {
    console.error("Error deleting holiday:", error);
    return { success: false, error: "เกิดข้อผิดพลาดในการลบวันหยุด: " + error.message };
  }
}

// 9. Admin: Update settings (closed days, capacities, hours)
export async function updateSettings(settingsData) {
  await ensureDb();
  try {
    const { default_closed_days, clinic_start_time, clinic_end_time, slot_duration_mins, max_bookings_per_slot } = settingsData;

    await query("UPDATE settings SET setting_value = ? WHERE setting_key = 'default_closed_days'", [JSON.stringify(default_closed_days)]);
    await query("UPDATE settings SET setting_value = ? WHERE setting_key = 'clinic_start_time'", [clinic_start_time]);
    await query("UPDATE settings SET setting_value = ? WHERE setting_key = 'clinic_end_time'", [clinic_end_time]);
    await query("UPDATE settings SET setting_value = ? WHERE setting_key = 'slot_duration_mins'", [slot_duration_mins.toString()]);
    await query("UPDATE settings SET setting_value = ? WHERE setting_key = 'max_bookings_per_slot'", [max_bookings_per_slot.toString()]);

    revalidatePath("/");
    revalidatePath("/admin");
    revalidatePath("/admin/settings");

    return { success: true, message: "บันทึกการตั้งค่าระบบเรียบร้อยแล้ว" };
  } catch (error) {
    console.error("Error updating settings:", error);
    return { success: false, error: "เกิดข้อผิดพลาดในการอัปเดตการตั้งค่า: " + error.message };
  }
}

// 10. Admin: Manage Services (CRUD)
export async function manageService(action, data) {
  await ensureDb();
  try {
    if (action === "add") {
      const { name, description, duration_mins, price } = data;
      if (!name) return { success: false, error: "กรุณาระบุชื่อบริการ" };
      await query(
        "INSERT INTO services (name, description, duration_mins, price, is_active) VALUES (?, ?, ?, ?, TRUE)",
        [name, description || "", parseInt(duration_mins, 10), parseFloat(price)]
      );
      revalidatePath("/");
      revalidatePath("/admin/settings");
      return { success: true, message: "เพิ่มบริการใหม่เรียบร้อยแล้ว" };
    } 
    
    if (action === "edit") {
      const { id, name, description, duration_mins, price, is_active } = data;
      if (!id || !name) return { success: false, error: "ข้อมูลสำหรับการแก้ไขไม่ครบถ้วน" };
      await query(
        "UPDATE services SET name = ?, description = ?, duration_mins = ?, price = ?, is_active = ? WHERE id = ?",
        [name, description || "", parseInt(duration_mins, 10), parseFloat(price), is_active ? 1 : 0, id]
      );
      revalidatePath("/");
      revalidatePath("/admin/settings");
      return { success: true, message: "ปรับปรุงข้อมูลบริการเรียบร้อยแล้ว" };
    }

    if (action === "delete") {
      const { id } = data;
      if (!id) return { success: false, error: "ระบุ ID ของบริการที่ต้องการลบ" };
      // Soft delete by marking is_active = FALSE to preserve historical booking logs
      await query("UPDATE services SET is_active = FALSE WHERE id = ?", [id]);
      revalidatePath("/");
      revalidatePath("/admin/settings");
      return { success: true, message: "ลบบริการเรียบร้อยแล้ว" };
    }

    return { success: false, error: "Action ไม่ถูกต้อง" };
  } catch (error) {
    console.error("Error managing service:", error);
    return { success: false, error: "เกิดข้อผิดพลาดในการจัดทำบริการ: " + error.message };
  }
}

// Helper to query detailed booking counts for dates in a range
export async function getBookedSlotsForDate(dateStr) {
  await ensureDb();
  try {
    const results = await query(
      "SELECT booking_time, COUNT(*) as count FROM bookings WHERE booking_date = ? AND status != 'cancelled' GROUP BY booking_time",
      [dateStr]
    );
    return { success: true, slots: results };
  } catch (error) {
    console.error("Error getting booked slots for date:", error);
    return { success: false, error: error.message };
  }
}
