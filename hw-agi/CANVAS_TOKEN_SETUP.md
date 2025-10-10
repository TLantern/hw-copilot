# Canvas Access Token Setup

This guide shows you how to generate a Canvas access token to connect your Canvas account.

## Steps to Generate a Canvas Access Token

### 1. Log in to Canvas
Go to your Canvas institution (e.g., `https://yourschool.instructure.com`) and log in.

### 2. Navigate to Account Settings
1. Click on **Account** in the left navigation menu
2. Click on **Settings**

### 3. Generate New Access Token
1. Scroll down to the **Approved Integrations** section
2. Click on **+ New Access Token**
3. In the dialog that appears:
   - **Purpose**: Enter a description (e.g., "HW Copilot Integration")
   - **Expiry**: (Optional) Set an expiration date or leave blank for no expiry
4. Click **Generate Token**

### 4. Copy Your Token
- A token will be displayed **ONLY ONCE**
- Copy the entire token and store it securely
- You won't be able to see this token again after closing the dialog

### 5. Connect to HW Copilot
1. Go to your HW Copilot dashboard
2. Click **Connect** on the Canvas card
3. Enter your Canvas URL (e.g., `https://yourschool.instructure.com`)
4. Paste the access token you copied
5. Click **Connect Canvas**

## What the Token Allows

The access token gives HW Copilot permission to:
- Read your user profile
- View your courses
- Access your assignments
- View assignment details and due dates

## Security Notes

- **Never share your access token** with anyone
- The token has the same permissions as your Canvas account
- You can revoke the token at any time from Canvas Settings → Approved Integrations
- If you suspect your token is compromised, delete it from Canvas and generate a new one

## Troubleshooting

### "Invalid credentials" Error
- Make sure you copied the entire token (they can be very long)
- Check that your Canvas URL is correct
- Verify the token hasn't expired

### "Network error" Error
- Check your internet connection
- Verify your Canvas URL is accessible
- Make sure your Canvas instance doesn't have unusual firewall restrictions

### Token Expired
- Go back to Canvas Settings → Approved Integrations
- Delete the old token
- Generate a new token
- Update the token in HW Copilot

## Additional Resources

- [Canvas API Documentation](https://canvas.instructure.com/doc/api/)
- [Canvas Student Guide - Access Tokens](https://community.canvaslms.com/t5/Student-Guide/How-do-I-manage-API-access-tokens-as-a-student/ta-p/273)

