import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Review } from "./pages/Review";
import { ConversationReview } from "./pages/ConversationReview";

function Home() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="text-center max-w-sm">
        <h1 className="text-4xl font-bold text-gray-900 mb-2">🇲🇽 Amigo</h1>
        <p className="text-gray-500 mb-8">
          Learn Spanish from your conversations
        </p>
        <div className="bg-white rounded-2xl shadow-lg p-6">
          <p className="text-gray-600 text-sm">
            Open a review link from your iMessage notifications to start reviewing cards.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/review/:token" element={<Review />} />
        <Route path="/review/conversation/:token" element={<ConversationReview />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
