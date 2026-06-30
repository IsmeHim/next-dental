import mysql from 'mysql2/promise';

const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'next-dental',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

export async function query(sql, params) {
  try {
    const [results] = await pool.execute(sql, params);
    return results;
  } catch (error) {
    console.error('Database query error:', error);
    throw error;
  }
}

// Function to initialize tables and seed default data if empty
export async function initDb() {
  console.log('Initializing database tables...');
  try {
    // 1. Services Table
    await query(`
      CREATE TABLE IF NOT EXISTS services (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        duration_mins INT DEFAULT 30,
        price DECIMAL(10, 2) DEFAULT 0.00,
        is_active BOOLEAN DEFAULT TRUE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 2. Holidays Table
    await query(`
      CREATE TABLE IF NOT EXISTS holidays (
        id INT AUTO_INCREMENT PRIMARY KEY,
        holiday_date DATE NOT NULL UNIQUE,
        name VARCHAR(255) NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 3. Settings Table
    await query(`
      CREATE TABLE IF NOT EXISTS settings (
        setting_key VARCHAR(255) PRIMARY KEY,
        setting_value TEXT NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // 4. Bookings Table
    await query(`
      CREATE TABLE IF NOT EXISTS bookings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        service_id INT,
        booking_date DATE NOT NULL,
        booking_time TIME NOT NULL,
        status VARCHAR(50) DEFAULT 'pending',
        prefix VARCHAR(50) NOT NULL,
        first_name VARCHAR(255) NOT NULL,
        last_name VARCHAR(255) NOT NULL,
        citizen_id VARCHAR(13) NOT NULL,
        phone_primary VARCHAR(20) NOT NULL,
        phone_secondary VARCHAR(20),
        line_id VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Seed default services if table is empty
    const servicesCount = await query('SELECT COUNT(*) as count FROM services');
    if (servicesCount[0].count === 0) {
      console.log('Seeding default services...');
      const defaultServices = [
        ['ตรวจสุขภาพช่องปากและฟัน', 'ตรวจสุขภาพฟันและเหงือกโดยละเอียด ให้คำแนะนำการรักษา', 30, 200.00],
        ['ขูดหินปูนและขัดฟัน', 'ขจัดคราบหินปูน คราบชากาแฟ เพื่อเหงือกและฟันที่แข็งแรง', 30, 900.00],
        ['อุดฟัน (สีเหมือนฟัน)', 'อุดฟันผุด้วยวัสดุคอมโพสิตเรซิน สีกลมกลืนกับเนื้อฟันธรรมชาติ', 30, 1000.00],
        ['ถอนฟัน', 'บริการถอนฟันที่ไม่สามารถเก็บรักษาไว้ได้ ภายใต้ยาชาเฉพาะจุด', 30, 800.00],
        ['ผ่าฟันคุด', 'ผ่าหรือถอนฟันคุดที่ฝังตัวอยู่ใต้เหงือกหรือกระดูกขากรรไกร', 60, 2500.00],
        ['รักษารากฟัน', 'รักษาการติดเชื้อของเนื้อเยื่อในโพรงประสาทฟันเพื่อเก็บรักษาฟันแท้', 60, 5000.00],
      ];
      for (const service of defaultServices) {
        await query(
          'INSERT INTO services (name, description, duration_mins, price) VALUES (?, ?, ?, ?)',
          service
        );
      }
    } else {
      // Clean up duplicates if table is not empty but has duplicated seeds
      await query(`
        DELETE s1 FROM services s1
        INNER JOIN services s2 
        WHERE s1.id > s2.id AND s1.name = s2.name
      `);
    }

    // Seed default settings if empty
    const settingsCount = await query('SELECT COUNT(*) as count FROM settings');
    if (settingsCount[0].count === 0) {
      console.log('Seeding default settings...');
      const defaultSettings = [
        ['default_closed_days', '[0, 6]'], // Saturday (6) and Sunday (0)
        ['clinic_start_time', '09:00'],
        ['clinic_end_time', '17:00'],
        ['slot_duration_mins', '60'],
        ['max_bookings_per_slot', '2'],
      ];
      for (const setting of defaultSettings) {
        await query(
          'INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)',
          setting
        );
      }
    }

    console.log('Database initialization completed successfully.');
  } catch (error) {
    console.error('Failed to initialize database tables:', error);
  }
}

export default pool;
