import React, { useState } from "react";

export default function AuthPage({ onLogin }) {
  const [email, setEmail] = useState("");
  const [mode, setMode] = useState("signup");

  const submit = async () => {
    try {
      const res = await fetch(`http://localhost:3000/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (data.token) {
        onLogin(data.token);
      } else {
        alert(data.error || "Auth failed");
      }
    } catch (e) {
      alert(String(e));
    }
  };

  return (
    <div>
      <h2>{mode === "signup" ? "Sign Up" : "Log In"}</h2>
      <input
        type="email"
        placeholder="Email"
        value={email}
        onChange={e => setEmail(e.target.value)}
      />
      <div style={{marginTop:8}}>
        <button onClick={submit}>{mode === "signup" ? "Sign Up" : "Log In"}</button>
        <button className="link" onClick={() => setMode(mode === "signup" ? "login" : "signup")}>
          {mode === "signup" ? "Switch to login" : "Switch to signup"}
        </button>
      </div>
    </div>
  );
}
