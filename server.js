// server.js - simple Node + Express + Socket.io backend
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'))); // put frontend files in /public when using server

// In-memory store (for demo). Replace with DB (Mongo, Firebase) for production.
let vehicles = []; 
let activeUsers = new Set();

app.get('/api/vehicles', (req, res) => res.json({ vehicles }));
app.post('/api/vehicles', (req, res) => {
  const body = req.body;
  if(Array.isArray(body.vehicles)) {
    vehicles = body.vehicles;
    io.emit('vehicles_update', vehicles);
    return res.json({ ok:true });
  }
  res.status(400).json({ ok:false });
});

io.on('connection', socket => {
  console.log('socket', socket.id);
  socket.emit('vehicles_update', vehicles);
  socket.on('vehicles_update', data => {
    vehicles = data;
    socket.broadcast.emit('vehicles_update', vehicles);
  });
  socket.on('user_join', username => {
    activeUsers.add(username);
    io.emit('active_users', activeUsers.size);
  });
  socket.on('user_leave', username => {
    activeUsers.delete(username);
    io.emit('active_users', activeUsers.size);
  });
  socket.on('disconnect', ()=>{
    // can't know username reliably here for demo
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, ()=> console.log('Server listening on', PORT));
