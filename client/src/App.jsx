import React, { useState } from "react";
import AuthPage from "./pages/AuthPage";
import UploadPage from "./pages/UploadPage";
import QueryPage from "./pages/QueryPage";

export default function App() {
  const [token, setToken] = useState(localStorage.getItem("token") || "");
  const [page, setPage] = useState(token ? "upload" : "auth");

  const handleLogin = (t) => {
    localStorage.setItem("token", t);
    setToken(t);
    setPage("upload");
  };

  const logout = () => {
    localStorage.removeItem("token");
    setToken("");
    setPage("auth");
  };

  return (
    <div className="app">
      <div className="card">
        <header className="header">
          <h1>RAG Dashboard</h1>
          {token && (
            <button className="link" onClick={logout}>Logout</button>
          )}
        </header>

        {page === "auth" && <AuthPage onLogin={handleLogin} />}
        {page === "upload" && <UploadPage token={token} goQuery={() => setPage("query")} />}
        {page === "query" && <QueryPage token={token} goUpload={() => setPage("upload")} />}
      </div>
    </div>
  );
}
