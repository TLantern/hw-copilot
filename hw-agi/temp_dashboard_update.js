// Add logout function after handleCanvasSubmit
const handleLogout = async () => {
  try {
    const response = await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include'
    });
    
    if (response.ok) {
      // Redirect to login page after successful logout
      window.location.href = '/login';
    } else {
      console.error('Logout failed');
    }
  } catch (error) {
    console.error('Logout error:', error);
  }
};

// Update the logout link to use onClick instead of href
<a 
  href="#" 
  onClick={(e) => {
    e.preventDefault();
    handleLogout();
  }}
  className="text-sm underline hover:no-underline cursor-pointer"
>
  Logout
</a>
