// Handles both the login form and the sign-up form.
const form = document.getElementById('auth-form');
const errorBox = document.getElementById('error');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.textContent = '';

  const button = form.querySelector('button');
  button.disabled = true; // stops double-clicks

  try {
    await api('POST', `/api/auth/${form.dataset.action}`, {
      email: form.email.value,
      password: form.password.value,
    });

    location.href = '/';
  } catch (err) {
    errorBox.textContent = err.message;
    button.disabled = false;
  }
});

