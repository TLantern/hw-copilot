import { NextResponse } from "next/server";
import { createUser, findUserByEmail, User } from "@/lib/users";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

export async function POST(request: Request) {
  try {
    const {name, email, password } = await request.json();
    if (!name || !email || !password) return NextResponse.json({ error: "Name, email and password required" }, { status: 400 });

    const existing = findUserByEmail(email);
    if (existing) return NextResponse.json({ error: "User already exists" }, { status: 409 });

    const passwordHash = await bcrypt.hash(password, 10);
    const user: User = { id: crypto.randomUUID(),name, email, passwordHash, createdAt: new Date().toISOString() };
    createUser(user);

    const token = jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: "7d" });
    const res = NextResponse.json({ ok: true });
    res.cookies.set("token", token, { httpOnly: true, sameSite: "lax", path: "/" });
    return res;
  } catch (e) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}
