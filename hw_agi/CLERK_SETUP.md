# Clerk Authentication Setup Guide

This project uses Clerk for authentication. Follow these steps to get it working:

## 1. Create a Clerk Account

1. Go to [https://clerk.com](https://clerk.com)
2. Sign up for a free account
3. Create a new application

## 2. Get Your Clerk Keys

1. In your Clerk Dashboard, navigate to **API Keys**
2. Copy your **Publishable Key** and **Secret Key**

## 3. Update Environment Variables

Open your `.env.local` file (or `env.local`) and replace the placeholder values:

```env
# Clerk Authentication
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_your_actual_publishable_key_here
CLERK_SECRET_KEY=sk_test_your_actual_secret_key_here
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/login
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/signup
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard
```

## 4. Configure Clerk Dashboard

In your Clerk Dashboard:

1. Go to **Paths** settings
2. Set the following URLs:
   - Sign-in URL: `/login`
   - Sign-up URL: `/signup`
   - After sign-in URL: `/dashboard`
   - After sign-up URL: `/dashboard`

## 5. Enable Authentication Methods

In Clerk Dashboard > **User & Authentication**:

1. Enable **Email** authentication
2. Optionally enable **Social logins** (Google, Apple, etc.)
3. Configure any additional settings you need

## 6. Test Your Setup

1. Restart your development server:
   ```bash
   npm run dev
   ```

2. Navigate to `http://localhost:3000/login`
3. Try signing up and signing in

## What's Been Implemented

✅ **Middleware** (`src/middleware.ts`)
- Protects `/dashboard` and `/settings` routes
- Automatically redirects unauthenticated users to login

✅ **Layout** (`src/app/layout.tsx`)
- Wrapped app with `ClerkProvider`
- Updated title to "EssapAI"

✅ **Login Page** (`src/app/login/page.tsx`)
- Uses Clerk's `<SignIn />` component
- Beautiful purple gradient background
- Links to signup page

✅ **Signup Page** (`src/app/signup/page.tsx`)
- Uses Clerk's `<SignUp />` component
- Beautiful purple gradient background
- Links to login page

## Protected Routes

The following routes are now protected and require authentication:
- `/dashboard` - Main dashboard
- `/settings` - User settings

Unauthenticated users will be automatically redirected to `/login`.

## Customizing Clerk UI

The Clerk components are styled to match your purple theme. You can further customize them by modifying the `appearance` prop in the SignIn/SignUp components.

## Need Help?

- [Clerk Documentation](https://clerk.com/docs)
- [Clerk Next.js Quickstart](https://clerk.com/docs/quickstarts/nextjs)
- [Clerk Discord](https://clerk.com/discord)

