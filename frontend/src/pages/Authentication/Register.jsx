import React from 'react'
import Auth from './auth_component/Auth'
import { useNavigate } from 'react-router-dom'
import axios from 'axios'
import { apiUrl } from '../../config/api'


const Register = () => {
  const navigate= useNavigate();

  const handleRegister= async (data) => {
    try{
      const response= await axios.post(apiUrl('/api/auth/register'), data); //api hit by sending data and getting response from backend
      if (response.status === 200) {
        console.log('Registration successful:', response.data);
        // Redirect to the login page
        navigate('/login');
      } else {
        console.error('Registration failed:', response.data);
        alert('Registration failed: ' + response.data.message);
      }


    } catch (error) {
      alert('An error occurred during registration.' + (error?.response?.data?.message ));
    }
  }

  return (
    
      <Auth type="REGISTER" onClick={handleRegister} />
    
    
  )
}

export default Register