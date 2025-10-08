import fs from "fs";
import path from "path";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";

export type User = { 
  id: string; 
  name: string;
  email: string; 
  passwordHash: string; 
  createdAt: string;
  canvasUrl?: string;
  canvasApiToken?: string;
  canvasConnectedAt?: string;
};

const dataDir = path.join(process.cwd(), "data");
const usersFile = path.join(dataDir, "users.json");

function ensureStore() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  if (!fs.existsSync(usersFile)) fs.writeFileSync(usersFile, JSON.stringify({ users: [] }, null, 2));
}

export function readUsers(): User[] {
  ensureStore();
  const raw = fs.readFileSync(usersFile, "utf-8");
  const data = JSON.parse(raw) as { users: User[] };
  return data.users;
}

export function writeUsers(users: User[]) {
  ensureStore();
  fs.writeFileSync(usersFile, JSON.stringify({ users }, null, 2));
}

export function findUserByEmail(email: string): User | undefined {
  return readUsers().find(u => u.email.toLowerCase() === email.toLowerCase());
}

export function createUser(user: User) {
  const users = readUsers();
  users.push(user);
  writeUsers(users);
}

export function updateUserCanvasConnection(userId: string, canvasUrl: string, canvasApiToken: string): boolean {
  const users = readUsers();
  const userIndex = users.findIndex(u => u.id === userId);
  if (userIndex === -1) return false;
  
  users[userIndex] = {
    ...users[userIndex],
    canvasUrl,
    canvasApiToken,
    canvasConnectedAt: new Date().toISOString()
  };
  
  writeUsers(users);
  return true;
}

export function findUserById(id: string): User | undefined {
  return readUsers().find(u => u.id === id);
}

export function verifyAuthToken(token: string): { userId: string; email: string } | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { sub: string; email: string };
    return { userId: decoded.sub, email: decoded.email };
  } catch (error) {
    return null;
  }
}
