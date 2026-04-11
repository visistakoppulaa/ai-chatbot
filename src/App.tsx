import { useEffect } from 'react';
import { Chatbot } from './components/Chatbot';
import { seedFAQs } from './services/faqService';
import { auth } from './firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { ErrorBoundary } from './components/ErrorBoundary';

export default function App() {
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user && user.email === "visistakoppula@gmail.com") {
        seedFAQs();
      }
    });
    return () => unsubscribe();
  }, []);

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden bg-slate-100">
      {/* Official College Website Iframe */}
      <iframe 
        src="https://www.vmtw.in/" 
        className="w-full h-full border-none"
        title="VMTW Official Website"
        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
      />

      {/* Overlay Banner for Context */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-indigo-600/90 backdrop-blur-md text-white px-4 py-2 rounded-full shadow-lg text-xs font-bold flex items-center gap-2 z-50 pointer-events-none">
        <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
        VMTW AI Assistant Overlay Mode
      </div>

      {/* Chatbot Component */}
      <ErrorBoundary>
        <Chatbot />
      </ErrorBoundary>
    </div>
  );
}
