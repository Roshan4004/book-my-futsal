import { BrowserRouter, Routes, Route } from 'react-router-dom'
import './App.css'
import Login from './pages/Authentication/Login'
import Register from './pages/Authentication/Register'
import Navbar from './pages/components/Navbar'
import AboutUs from './pages/components/AboutUs'
import Footer from './pages/components/Footer'
import Contact from './pages/components/contact'

function App() {


  return (
    <div>
      <BrowserRouter>
        <Routes>
          <Route path='/login' element={<Login />} />
          <Route path='/register' element={<Register />} />
          <Route path='/navbar' element={<Navbar />} />
          <Route path='/about' element={<AboutUs />} />
          <Route path='/footer' element={<Footer />} />
          <Route path='/contact' element={<Contact />} />
          <Route path='/*' element={<div>Futsal Management App</div>} />
        </Routes>
      </BrowserRouter>
    </div>
  )
}

export default App
