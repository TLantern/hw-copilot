# Google Docs API Setup Instructions

## 1. Create Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Note your Project ID

## 2. Enable Required APIs

1. Go to "APIs & Services" > "Library"
2. Search and enable:
   - **Google Docs API**
   - **Google Drive API**

## 3. Create Service Account

1. Go to "APIs & Services" > "Credentials"
2. Click "Create Credentials" > "Service Account"
3. Fill in:
   - Name: `hw-copilot-docs-service`
   - Description: `Service account for HW Copilot Google Docs integration`
4. Click "Create and Continue"
5. Skip role assignment (click "Continue")
6. Click "Done"

## 4. Generate Service Account Key

1. Find your service account in the credentials list
2. Click on the service account email
3. Go to "Keys" tab
4. Click "Add Key" > "Create new key"
5. Choose "JSON" format
6. Download the JSON file

## 5. Extract Credentials from JSON

Open the downloaded JSON file and extract these values:

```json
{
  "type": "service_account",
  "project_id": "your-project-id",
  "private_key_id": "your-private-key-id",
  "private_key": "-----BEGIN PRIVATE KEY-----\nyour-private-key\n-----END PRIVATE KEY-----\n",
  "client_email": "your-service-account@your-project.iam.gserviceaccount.com",
  "client_id": "your-client-id",
  ...
}
```

## 6. Update Environment Variables

Replace the placeholder values in your `.env.local` file:

```bash
GOOGLE_PROJECT_ID=your-actual-project-id
GOOGLE_PRIVATE_KEY_ID=your-actual-private-key-id
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nyour-actual-private-key\n-----END PRIVATE KEY-----"
GOOGLE_CLIENT_EMAIL=your-actual-service-account@your-project.iam.gserviceaccount.com
GOOGLE_CLIENT_ID=your-actual-client-id
```

## 7. Test the Integration

1. Restart your development server
2. Try the "Process Assignment" button on a writing assignment
3. Check the console logs for Google Docs creation status

## Troubleshooting

- **401 Unauthorized**: Check that all environment variables are set correctly
- **403 Forbidden**: Ensure the APIs are enabled in your Google Cloud project
- **Invalid credentials**: Verify the JSON key file was downloaded correctly

## Security Notes

- Never commit the service account JSON file to version control
- Use environment variables for all credentials
- Consider using Google Cloud Secret Manager for production
