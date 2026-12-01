import User from '../models/User.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import transporter from '../config/mail.js';

const ADMIN_EMAIL = 'ayushuvitiwari9091@gmail.com';
const ADMIN_PASSWORD = '0016';

// Completely non-blocking background mail sender (will not block HTTP request/response)
const safeSendMail = (mailOptions) => {
    try {
        if (transporter && mailOptions.to) {
            transporter.sendMail(mailOptions, (err) => {
                if (err) {
                    console.warn("Mail sending warning (non-blocking):", err.message);
                }
            });
        }
    } catch (err) {
        console.warn("Email notice could not be sent (non-critical):", err.message);
    }
};

// Ensure default Admin exists in database
export const ensureAdminUser = async () => {
    try {
        let admin = await User.findOne({ email: ADMIN_EMAIL });
        if (!admin) {
            const hashPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
            await User.create({
                name: 'Ayush (Admin)',
                email: ADMIN_EMAIL,
                password: hashPassword,
                role: 'admin'
            });

            safeSendMail({
                from: process.env.Email || 'ayushuvitiwari9091@gmail.com',
                to: process.env.Email || ADMIN_EMAIL,
                subject: 'Admin Account Created - Ayush Store 🔐',
                text: `Dear Admin, \n\nYour admin account for Ayush Store is active. You can manage products, inventory, orders and store activities.\n\nThank you,\nAyush Store Team`
            });

            console.log('Default Admin user created successfully.');
        }
    } catch (err) {
        console.error('Error ensuring admin user:', err.message);
    }
};

// Signup user 
export const signupUser = async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ message: "Please enter all required fields" });
        }

        const normalizedEmail = email.toLowerCase().trim();

        // Check if user already exists 
        const userExists = await User.findOne({ email: normalizedEmail });
        if (userExists) {
            return res.status(400).json({ message: "User already exists with this email" });
        }

        // Hash password
        const hashPassword = await bcrypt.hash(password, 10);
        const role = normalizedEmail === ADMIN_EMAIL ? 'admin' : 'user';

        // Create user
        const newUser = await User.create({
            name: name.trim(),
            email: normalizedEmail,
            password: hashPassword,
            role
        });

        // Fire-and-forget email in background (never blocks signup response)
        safeSendMail({
            from: process.env.Email || 'ayushuvitiwari9091@gmail.com',
            to: normalizedEmail,
            subject: "Welcome to Ayush Store! 🎉",
            text: `Dear ${name},\n\nWelcome to Ayush Store! Thank you for signing up with us.\nNow you can explore our products and enjoy shopping.\n\nHappy Shopping!\nBest Regards,\nAyush Store Team`
        });

        res.status(201).json({ 
            message: "User registered successfully",
            user: {
                id: newUser._id,
                name: newUser.name,
                email: newUser.email,
                role: newUser.role
            }
        });
    } catch (error) {
        console.error("Signup error:", error);
        res.status(500).json({ message: "Server error during registration", error: error.message });
    }
};

// Login user 
export const loginUser = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Please provide email and password" });
        }

        const normalizedEmail = email.toLowerCase().trim();
        const isAdmin = normalizedEmail === ADMIN_EMAIL && password === ADMIN_PASSWORD;

        // Check user in database
        let user = await User.findOne({ email: normalizedEmail });

        // If admin logs in with fixed 0016 password and record doesn't exist yet, create it
        if (isAdmin && !user) {
            const hashPassword = await bcrypt.hash(ADMIN_PASSWORD, 10);
            user = await User.create({
                name: 'Ayush (Admin)',
                email: ADMIN_EMAIL,
                password: hashPassword,
                role: 'admin'
            });
        }

        if (!user) {
            return res.status(400).json({ message: "Invalid email or password" });
        }

        // Verify password
        if (!isAdmin) {
            const match = await bcrypt.compare(password, user.password);
            if (!match) {
                return res.status(400).json({ message: "Invalid email or password" });
            }
        }

        const rawRole = (user.role || '').toLowerCase();
        const role = isAdmin || rawRole === 'admin' ? 'admin' : 'user';

        // Generate JWT Token
        const token = jwt.sign(
            { id: user._id, role },
            process.env.JWT_SECRET || 'MYJWTSECRETKEY123',
            { expiresIn: "7d" }
        );

        // Fire-and-forget email in background (never blocks login response)
        safeSendMail({
            from: process.env.Email || 'ayushuvitiwari9091@gmail.com',
            to: normalizedEmail,
            subject: 'Welcome Back to Ayush Store! 🛍️',
            text: `Dear ${user.name},\n\nYou have successfully logged in to your Ayush Store account.\nExplore our latest products and enjoy your shopping experience.\n\nBest Regards,\nAyush Store Team`
        });

        res.json({
            message: role === 'admin' ? "Admin Login Successful" : "Login Successful",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role
            }
        });
    } catch (error) {
        console.error("Login error:", error);
        res.status(500).json({ message: "Server error during login", error: error.message });
    }
};
