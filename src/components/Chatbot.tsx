import React, { useState, useRef, useEffect } from 'react';
import { MessageCircle, X, Send, Loader2, School, Info, Users, BookOpen, MapPin, Phone, Mail, Globe, ChevronRight, Sparkles, Heart, History, Plus, Trash2, ThumbsUp, ThumbsDown, Maximize2, Minimize2, Bot, Cpu, Download } from 'lucide-react';
import Markdown from 'react-markdown';
import { getGeminiResponse } from '../services/geminiService';
import { getFAQs, FAQ } from '../services/faqService';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { auth as firebaseAuth } from '../firebase';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged } from 'firebase/auth';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { motion, AnimatePresence } from 'motion/react';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface Message {
  role: 'user' | 'model';
  content: string;
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  timestamp: number;
}

const QUICK_ACTIONS = [
  { label: 'Interested to Join?', icon: Heart, query: 'SHOW_LEAD_FORM' },
  { label: 'Time Table', icon: BookOpen, query: 'I want to see the time table.', contextPrompt: 'Which Year, Semester, and Branch? (e.g., 2nd Year, 1st Sem, CSE)' },
  { label: 'Fee Structure', icon: BookOpen, query: 'What is the fee structure?', contextPrompt: 'Which Course/Department are you interested in?' },
  { label: 'Faculty Info', icon: Users, query: 'Tell me about the faculty.', contextPrompt: 'Which Department? (CSE, ECE, IT, etc.)' },
  { label: 'Admissions', icon: School, query: 'What is the admission process?', contextPrompt: 'Which Year/Program? (e.g., B.Tech 2024)' },
  { label: 'Contact Details', icon: Phone, query: 'Give me the college contact numbers and address.' },
];

const STORAGE_KEY = 'vmtw_chat_sessions';

export const Chatbot: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [dimensions, setDimensions] = useState({ width: 550, height: 700, bottom: 24, right: 24 });
  const [isResizing, setIsResizing] = useState<false | string>(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'info' | 'history'>('chat');
  const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({});
  const [input, setInput] = useState('');
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [leadData, setLeadData] = useState({
    name: '',
    phone: '',
    intermediateMarks: '',
    source: '',
    address: '',
    department: ''
  });
  const [isSubmittingLead, setIsSubmittingLead] = useState(false);
  const [leadSubmitted, setLeadSubmitted] = useState(false);
  const [isAdminLoading, setIsAdminLoading] = useState(false);
  const [activeQuickAction, setActiveQuickAction] = useState<any | null>(null);
  const [quickActionContext, setQuickActionContext] = useState('');
  const [faqs, setFaqs] = useState<FAQ[]>([]);
  const [user, setUser] = useState(firebaseAuth.currentUser);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const isInitialMount = useRef(true);
  const resizeRef = useRef<{ startX: number, startY: number, startWidth: number, startHeight: number, startBottom: number, startRight: number } | null>(null);

  // Initialize sessions from localStorage
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
      setUser(user);
    });

    const fetchFaqs = async () => {
      const data = await getFAQs();
      setFaqs(data);
    };
    fetchFaqs();

    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed);
          setCurrentSessionId(parsed[0].id);
        } else {
          createNewSession();
        }
      } catch (e) {
        console.error("Failed to parse sessions", e);
        createNewSession();
      }
    } else {
      createNewSession();
    }
  }, []);

  // Save sessions to localStorage whenever they change
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
  }, [sessions]);

  const createNewSession = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New Conversation',
      messages: [
        { role: 'model', content: "Hi there! Welcome to **Vignan's Institute of Management and Technology for Women (VMTW)**! I'm your friendly AI Assistant. How can I help you today? ✨" }
      ],
      timestamp: Date.now(),
    };
    setSessions(prev => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    setActiveTab('chat');
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions(prev => {
      const updated = prev.filter(s => s.id !== id);
      if (updated.length === 0) {
        const newSession: ChatSession = {
          id: Date.now().toString(),
          title: 'New Conversation',
          messages: [
            { role: 'model', content: "Hi there! Welcome to **Vignan's Institute of Management and Technology for Women (VMTW)**! I'm your friendly AI Assistant. How can I help you today? ✨" }
          ],
          timestamp: Date.now(),
        };
        setCurrentSessionId(newSession.id);
        return [newSession];
      }
      
      if (currentSessionId === id) {
        setCurrentSessionId(updated[0].id);
      }
      return updated;
    });
  };

  const clearAllHistory = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New Conversation',
      messages: [
        { role: 'model', content: "Hi there! Welcome to **Vignan's Institute of Management and Technology for Women (VMTW)**! I'm your friendly AI Assistant. How can I help you today? ✨" }
      ],
      timestamp: Date.now(),
    };
    setSessions([newSession]);
    setCurrentSessionId(newSession.id);
    setShowClearConfirm(false);
  };

  const currentSession = sessions.find(s => s.id === currentSessionId) || sessions[0];
  const messages = currentSession?.messages || [];

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (activeTab === 'chat') {
      scrollToBottom();
    }
  }, [messages, activeTab]);

  // Resize logic
  const handleResizeMouseDown = (e: React.MouseEvent, direction: string) => {
    e.preventDefault();
    e.stopPropagation();
    setIsResizing(direction);
    resizeRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      startWidth: dimensions.width,
      startHeight: dimensions.height,
      startBottom: dimensions.bottom,
      startRight: dimensions.right
    };
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing || !resizeRef.current) return;
      
      const { startX, startY, startWidth, startHeight, startBottom, startRight } = resizeRef.current;
      const deltaX = e.clientX - startX;
      const deltaY = e.clientY - startY;

      setDimensions(prev => {
        let newWidth = startWidth;
        let newHeight = startHeight;
        let newBottom = startBottom;
        let newRight = startRight;

        // Vertical resizing
        if (isResizing.includes('n')) {
          newHeight = Math.max(400, startHeight - deltaY);
        } else if (isResizing.includes('s')) {
          newHeight = Math.max(400, startHeight + deltaY);
          newBottom = Math.max(10, startBottom - deltaY);
        }

        // Horizontal resizing
        if (isResizing.includes('w')) {
          newWidth = Math.max(320, startWidth - deltaX);
        } else if (isResizing.includes('e')) {
          newWidth = Math.max(320, startWidth + deltaX);
          newRight = Math.max(10, startRight - deltaX);
        }

        // Ensure it doesn't go off screen at the top
        const maxAllowedHeight = window.innerHeight - newBottom - 100; // 100 for toggle button space
        newHeight = Math.min(newHeight, maxAllowedHeight);

        return { width: newWidth, height: newHeight, bottom: newBottom, right: newRight };
      });
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      resizeRef.current = null;
    };

    if (isResizing) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const handleSend = async (text?: string) => {
    const messageText = text || input;
    if (!messageText.trim() || isLoading) return;

    if (messageText === 'SHOW_LEAD_FORM') {
      setShowLeadForm(true);
      setActiveTab('chat');
      return;
    }

    const userMessage: Message = { role: 'user', content: messageText };
    
    // Update local state first
    const updatedMessages = [...messages, userMessage];
    setSessions(prev => prev.map(s => 
      s.id === currentSessionId 
        ? { 
            ...s, 
            messages: updatedMessages, 
            timestamp: Date.now(),
            title: s.messages.length === 1 ? messageText.slice(0, 30) + (messageText.length > 30 ? '...' : '') : s.title
          } 
        : s
    ));
    
    setInput('');
    setIsLoading(true);
    setActiveTab('chat');

    try {
      const history = messages.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.content }]
      }));

      // Create a placeholder for the model response
      const modelMessage: Message = { role: 'model', content: '' };
      setSessions(prev => prev.map(s => 
        s.id === currentSessionId 
          ? { ...s, messages: [...updatedMessages, modelMessage], timestamp: Date.now() } 
          : s
      ));

      const response = await getGeminiResponse(messageText, history, faqs, (chunkText) => {
        setSessions(prev => prev.map(s => 
          s.id === currentSessionId 
            ? { 
                ...s, 
                messages: s.messages.map((msg, idx) => 
                  idx === s.messages.length - 1 ? { ...msg, content: chunkText } : msg
                )
              } 
            : s
        ));
      });
      
    } catch (error) {
      console.error("Chat error:", error);
      const errorMessage: Message = { role: 'model', content: "I'm having trouble connecting right now. Please try again later." };
      setSessions(prev => prev.map(s => 
        s.id === currentSessionId 
          ? { ...s, messages: [...updatedMessages, errorMessage], timestamp: Date.now() } 
          : s
      ));
    } finally {
      setIsLoading(false);
    }
  };

  const handleLeadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingLead(true);
    const path = 'leads';
    try {
      const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');
      
      await addDoc(collection(db, path), {
        ...leadData,
        createdAt: serverTimestamp()
      });
      
      setLeadSubmitted(true);
      setTimeout(() => {
        setShowLeadForm(false);
        setLeadSubmitted(false);
        setLeadData({ name: '', phone: '', intermediateMarks: '', source: '', address: '', department: '' });
        
        // Add a confirmation message to the chat
        const modelMessage: Message = { 
          role: 'model', 
          content: "Thank you for your interest in **VMTW**! We have received your details and our admissions team will get in touch with you shortly. ✨" 
        };
        setSessions(prev => prev.map(s => 
          s.id === currentSessionId 
            ? { ...s, messages: [...s.messages, modelMessage], timestamp: Date.now() } 
            : s
        ));
      }, 2000);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsSubmittingLead(false);
    }
  };

  const handleLogin = async () => {
    setIsAdminLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(firebaseAuth, provider);
    } catch (error) {
      console.error("Login error:", error);
    } finally {
      setIsAdminLoading(false);
    }
  };

  const handleLogout = async () => {
    setIsAdminLoading(true);
    try {
      await signOut(firebaseAuth);
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      setIsAdminLoading(false);
    }
  };

  const exportChat = () => {
    const session = sessions.find(s => s.id === currentSessionId);
    if (!session) return;

    const text = session.messages.map(m => `${m.role === 'user' ? 'You' : 'Assistant'}: ${m.content}`).join('\n\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vmtw-chat-${session.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div 
      className="fixed z-50 flex flex-col items-end font-sans transition-all duration-75"
      style={{
        bottom: `${dimensions.bottom}px`,
        right: `${dimensions.right}px`,
      }}
    >
      {/* Chat Window */}
      {isOpen && (
        <div 
          style={!isExpanded ? { 
            width: `${dimensions.width}px`, 
            height: `${dimensions.height}px`,
            maxHeight: 'calc(100vh - 100px)',
            minHeight: '400px'
          } : {}}
          className={cn(
            "mb-4 bg-white rounded-[2.5rem] shadow-[0_25px_60px_rgba(0,0,0,0.3)] border border-indigo-100 flex flex-col overflow-hidden animate-in zoom-in-95 slide-in-from-bottom-10 duration-500 ease-out transition-all relative",
            isExpanded 
              ? "w-[95vw] sm:w-[800px] h-[85vh] max-h-[90vh]" 
              : ""
          )}
        >
          {/* Resize Handles - All Borders */}
          {!isExpanded && (
            <>
              {/* Top Handle */}
              <div 
                onMouseDown={(e) => handleResizeMouseDown(e, 'n')}
                className="absolute top-0 left-8 right-8 h-1.5 cursor-n-resize z-50 hover:bg-indigo-400/30 transition-colors rounded-full"
              />
              {/* Bottom Handle */}
              <div 
                onMouseDown={(e) => handleResizeMouseDown(e, 's')}
                className="absolute bottom-0 left-8 right-8 h-1.5 cursor-s-resize z-50 hover:bg-indigo-400/30 transition-colors rounded-full"
              />
              {/* Left Handle */}
              <div 
                onMouseDown={(e) => handleResizeMouseDown(e, 'w')}
                className="absolute top-8 bottom-8 left-0 w-1.5 cursor-w-resize z-50 hover:bg-indigo-400/30 transition-colors rounded-full"
              />
              {/* Right Handle */}
              <div 
                onMouseDown={(e) => handleResizeMouseDown(e, 'e')}
                className="absolute top-8 bottom-8 right-0 w-1.5 cursor-e-resize z-50 hover:bg-indigo-400/30 transition-colors rounded-full"
              />
              
              {/* Corners */}
              <div 
                onMouseDown={(e) => handleResizeMouseDown(e, 'nw')}
                className="absolute top-0 left-0 w-6 h-6 cursor-nw-resize z-[60] hover:bg-indigo-400/30 rounded-tl-[2.5rem] transition-colors"
              />
              <div 
                onMouseDown={(e) => handleResizeMouseDown(e, 'ne')}
                className="absolute top-0 right-0 w-6 h-6 cursor-ne-resize z-[60] hover:bg-indigo-400/30 rounded-tr-[2.5rem] transition-colors"
              />
              <div 
                onMouseDown={(e) => handleResizeMouseDown(e, 'sw')}
                className="absolute bottom-0 left-0 w-6 h-6 cursor-sw-resize z-[60] hover:bg-indigo-400/30 rounded-bl-[2.5rem] transition-colors"
              />
              <div 
                onMouseDown={(e) => handleResizeMouseDown(e, 'se')}
                className="absolute bottom-0 right-0 w-6 h-6 cursor-se-resize z-[60] hover:bg-indigo-400/30 rounded-br-[2.5rem] transition-colors"
              />
            </>
          )}
          {/* Header */}
          <div className="bg-gradient-to-br from-[#1a237e] via-[#283593] to-[#3949ab] px-6 py-4 text-white relative overflow-hidden">
            {/* Cute Decorative Elements */}
            <div className="absolute top-0 right-0 w-40 h-40 bg-[#ff9800] rounded-full blur-[80px] opacity-20 -mr-20 -mt-20" />
            <div className="absolute bottom-0 left-0 w-24 h-24 bg-indigo-400 rounded-full blur-[60px] opacity-10 -ml-12 -mb-12" />
            
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-4">
                <div className="bg-white p-1.5 rounded-2xl shadow-lg transform rotate-3 hover:rotate-0 transition-transform duration-300 w-12 h-12 flex items-center justify-center overflow-hidden">
                  <img 
                    src="https://www.vmtw.in/images/header/logo.png" 
                    alt="VMTW Logo" 
                    className="w-full h-full object-contain"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "https://ui-avatars.com/api/?name=VMTW&background=1a237e&color=fff";
                    }}
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-black text-2xl leading-tight tracking-tight">VMTW Support</h3>
                    <Sparkles size={16} className="text-[#ff9800] animate-pulse" />
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
                    <p className="text-[10px] text-indigo-100/90 uppercase tracking-widest font-bold">Always here for you</p>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button 
                  onClick={exportChat}
                  className="hover:bg-white/20 p-2.5 rounded-2xl transition-all active:scale-90 text-white/80 hover:text-white"
                  title="Export Chat"
                >
                  <Download size={18} />
                </button>
                <button 
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="hover:bg-white/20 p-2.5 rounded-2xl transition-all active:scale-90 text-white/80 hover:text-white hidden sm:block"
                  title={isExpanded ? "Shrink" : "Expand"}
                >
                  {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
                <button 
                  onClick={() => setIsOpen(false)}
                  className="hover:bg-white/20 p-2.5 rounded-2xl transition-all active:scale-90"
                >
                  <X size={22} />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-6 mt-4 relative z-10">
              <button 
                onClick={() => setActiveTab('chat')}
                className={cn(
                  "text-xs font-black pb-2 transition-all border-b-3 rounded-t-sm",
                  activeTab === 'chat' ? "border-[#ff9800] text-white" : "border-transparent text-indigo-200/70 hover:text-white"
                )}
              >
                Chat
              </button>
              <button 
                onClick={() => setActiveTab('history')}
                className={cn(
                  "text-xs font-black pb-2 transition-all border-b-3 rounded-t-sm",
                  activeTab === 'history' ? "border-[#ff9800] text-white" : "border-transparent text-indigo-200/70 hover:text-white"
                )}
              >
                History
              </button>
              <button 
                onClick={() => setActiveTab('info')}
                className={cn(
                  "text-xs font-black pb-2 transition-all border-b-3 rounded-t-sm",
                  activeTab === 'info' ? "border-[#ff9800] text-white" : "border-transparent text-indigo-200/70 hover:text-white"
                )}
              >
                Info
              </button>
            </div>
          </div>

          {activeTab === 'chat' ? (
            <>
              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto p-6 space-y-8 bg-[#fdfdff] relative">
                {/* Lead Form Overlay */}
                <AnimatePresence>
                  {showLeadForm && (
                    <motion.div 
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 20 }}
                      className="absolute inset-0 z-30 bg-white/95 backdrop-blur-md p-6 overflow-y-auto"
                    >
                      <div className="max-w-md mx-auto space-y-6">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="bg-indigo-100 p-2 rounded-xl text-[#1a237e]">
                              <Heart size={20} fill="currentColor" />
                            </div>
                            <h4 className="font-display font-black text-xl text-slate-900">Join VMTW</h4>
                          </div>
                          <button 
                            onClick={() => setShowLeadForm(false)}
                            className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                          >
                            <X size={20} />
                          </button>
                        </div>

                        {leadSubmitted ? (
                          <div className="py-12 text-center space-y-4 animate-in zoom-in-95 duration-500">
                            <div className="w-20 h-20 bg-emerald-100 text-emerald-500 rounded-full flex items-center justify-center mx-auto">
                              <Sparkles size={40} />
                            </div>
                            <h5 className="font-display font-black text-2xl text-slate-900">Success!</h5>
                            <p className="text-sm text-slate-500 font-medium">Your application interest has been recorded. We'll contact you soon!</p>
                          </div>
                        ) : (
                          <form onSubmit={handleLeadSubmit} className="space-y-4">
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Full Name</label>
                              <input 
                                required
                                type="text"
                                value={leadData.name}
                                onChange={e => setLeadData({...leadData, name: e.target.value})}
                                placeholder="Enter your full name"
                                className="w-full px-4 py-3 bg-slate-50 border-2 border-transparent rounded-xl focus:bg-white focus:border-indigo-100 transition-all text-sm font-medium"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Phone Number</label>
                              <input 
                                required
                                type="tel"
                                value={leadData.phone}
                                onChange={e => setLeadData({...leadData, phone: e.target.value})}
                                placeholder="Your contact number"
                                className="w-full px-4 py-3 bg-slate-50 border-2 border-transparent rounded-xl focus:bg-white focus:border-indigo-100 transition-all text-sm font-medium"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Intermediate Marks</label>
                              <input 
                                required
                                type="text"
                                value={leadData.intermediateMarks}
                                onChange={e => setLeadData({...leadData, intermediateMarks: e.target.value})}
                                placeholder="e.g. 950/1000 or 95%"
                                className="w-full px-4 py-3 bg-slate-50 border-2 border-transparent rounded-xl focus:bg-white focus:border-indigo-100 transition-all text-sm font-medium"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Interested Branch/Department</label>
                              <select 
                                required
                                value={leadData.department}
                                onChange={e => setLeadData({...leadData, department: e.target.value})}
                                className="w-full px-4 py-3 bg-slate-50 border-2 border-transparent rounded-xl focus:bg-white focus:border-indigo-100 transition-all text-sm font-medium appearance-none"
                              >
                                <option value="">Select a department</option>
                                <option value="CSE">Computer Science & Engineering (CSE)</option>
                                <option value="ECE">Electronics & Communication Engineering (ECE)</option>
                                <option value="IT">Information Technology (IT)</option>
                                <option value="AI&ML">Artificial Intelligence & Machine Learning (AI&ML)</option>
                                <option value="AI&DS">Artificial Intelligence & Data Science (AI&DS)</option>
                              </select>
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">How did you hear about us?</label>
                              <select 
                                required
                                value={leadData.source}
                                onChange={e => setLeadData({...leadData, source: e.target.value})}
                                className="w-full px-4 py-3 bg-slate-50 border-2 border-transparent rounded-xl focus:bg-white focus:border-indigo-100 transition-all text-sm font-medium appearance-none"
                              >
                                <option value="">Select an option</option>
                                <option value="Social Media">Social Media</option>
                                <option value="Friends/Family">Friends/Family</option>
                                <option value="Newspaper">Newspaper</option>
                                <option value="Website">Website</option>
                                <option value="Other">Other</option>
                              </select>
                            </div>
                            <div className="space-y-1.5">
                              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">Address</label>
                              <textarea 
                                required
                                value={leadData.address}
                                onChange={e => setLeadData({...leadData, address: e.target.value})}
                                placeholder="Your full address"
                                rows={3}
                                className="w-full px-4 py-3 bg-slate-50 border-2 border-transparent rounded-xl focus:bg-white focus:border-indigo-100 transition-all text-sm font-medium resize-none"
                              />
                            </div>
                            <button 
                              type="submit"
                              disabled={isSubmittingLead}
                              className="w-full py-4 bg-[#1a237e] text-white rounded-2xl text-sm font-black hover:bg-[#283593] transition-all shadow-lg shadow-indigo-100 active:scale-95 disabled:bg-slate-300 flex items-center justify-center gap-2"
                            >
                              {isSubmittingLead ? (
                                <>
                                  <Loader2 size={18} className="animate-spin" />
                                  Submitting...
                                </>
                              ) : (
                                "Submit Interest"
                              )}
                            </button>
                          </form>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex flex-col max-w-[90%]",
                      msg.role === 'user' ? "ml-auto items-end" : "mr-auto items-start"
                    )}
                  >
                    <div
                      className={cn(
                        "p-4.5 rounded-[1.5rem] shadow-sm leading-relaxed relative group/msg",
                        msg.role === 'user' 
                          ? "bg-[#1a237e] text-white rounded-tr-none shadow-indigo-100" 
                          : "bg-white border border-indigo-50 text-slate-800 rounded-tl-none shadow-slate-100"
                      )}
                    >
                      <div className="markdown-body prose prose-sm max-w-none prose-indigo prose-a:text-[#ff9800] prose-a:font-bold prose-a:no-underline hover:prose-a:underline">
                        <Markdown
                          components={{
                            a: ({ node, ...props }) => {
                              const href = props.href || '';
                              
                              // Check if it's already an absolute URL
                              const isAbsolute = /^(https?:\/\/)/i.test(href);
                              
                              let finalHref = href;
                              
                              if (!isAbsolute && href) {
                                const trimmedHref = href.trim();
                                // Check if it's a relative path or just a filename (e.g., admissions.php)
                                const isRelative = trimmedHref.startsWith('/') || trimmedHref.startsWith('./') || trimmedHref.startsWith('../');
                                const isInternalPage = trimmedHref.endsWith('.php') || trimmedHref.endsWith('.html') || trimmedHref.endsWith('.pdf') || 
                                                     ['admissions', 'faculty', 'departments', 'contact', 'infrastructure', 'placements'].includes(trimmedHref.toLowerCase());
                                
                                if (isRelative || isInternalPage) {
                                  // Prepend college domain to relative paths or filenames
                                  const cleanPath = trimmedHref.replace(/^(\.\/|\.\.\/)/, '');
                                  finalHref = `https://www.vmtw.in${cleanPath.startsWith('/') ? '' : '/'}${cleanPath}${isInternalPage && !cleanPath.includes('.') && !cleanPath.endsWith('/') ? '.php' : ''}`;
                                } else if (trimmedHref.toLowerCase().includes('vmtw.in')) {
                                  // Handle vmtw.in links without protocol
                                  finalHref = trimmedHref.startsWith('www.') ? `https://${trimmedHref}` : `https://www.${trimmedHref}`;
                                } else {
                                  // Likely a domain without protocol (e.g., google.com)
                                  // If it contains a dot and no spaces, treat as external
                                  if (trimmedHref.includes('.') && !trimmedHref.includes(' ')) {
                                    finalHref = `https://${trimmedHref}`;
                                  } else {
                                    // Fallback to college domain for ambiguous strings
                                    finalHref = `https://www.vmtw.in/${trimmedHref}`;
                                  }
                                }
                              }
                              
                              return (
                                <a 
                                  {...props} 
                                  href={finalHref}
                                  target="_blank" 
                                  rel="noopener noreferrer" 
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-[#1a237e] rounded-lg font-bold no-underline hover:bg-[#1a237e] hover:text-white transition-all border border-indigo-100 mt-2"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                  }}
                                >
                                  {props.children}
                                  <Globe size={12} />
                                </a>
                              );
                            },
                          }}
                        >
                          {msg.content}
                        </Markdown>
                      </div>

                      {/* Feedback Buttons for Model Responses */}
                      {msg.role === 'model' && (
                        <div className="flex items-center gap-2 mt-4 pt-3 border-t border-slate-50 opacity-0 group-hover/msg:opacity-100 transition-opacity">
                          <button 
                            onClick={() => setFeedback(prev => ({ ...prev, [`${currentSessionId}-${i}`]: 'up' }))}
                            className={cn(
                              "p-1.5 rounded-lg transition-all hover:bg-emerald-50 hover:text-emerald-500",
                              feedback[`${currentSessionId}-${i}`] === 'up' ? "text-emerald-500 bg-emerald-50" : "text-slate-300"
                            )}
                            title="Helpful"
                          >
                            <ThumbsUp size={14} fill={feedback[`${currentSessionId}-${i}`] === 'up' ? "currentColor" : "none"} />
                          </button>
                          <button 
                            onClick={() => setFeedback(prev => ({ ...prev, [`${currentSessionId}-${i}`]: 'down' }))}
                            className={cn(
                              "p-1.5 rounded-lg transition-all hover:bg-red-50 hover:text-red-500",
                              feedback[`${currentSessionId}-${i}`] === 'down' ? "text-red-500 bg-red-50" : "text-slate-300"
                            )}
                            title="Not helpful"
                          >
                            <ThumbsDown size={14} fill={feedback[`${currentSessionId}-${i}`] === 'down' ? "currentColor" : "none"} />
                          </button>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-2 px-2 font-bold uppercase tracking-wider">
                      {msg.role === 'user' ? 'You' : 'VMTW Assistant'}
                    </span>
                  </div>
                ))}
                {isLoading && (
                  <div className="flex flex-col items-start max-w-[90%] mr-auto">
                    <div className="bg-white border border-indigo-50 p-5 rounded-[1.5rem] rounded-tl-none shadow-sm flex items-center gap-4">
                      <div className="flex gap-1.5">
                        <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.3s]" />
                        <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce [animation-delay:-0.15s]" />
                        <span className="w-2 h-2 bg-indigo-400 rounded-full animate-bounce" />
                      </div>
                      <span className="text-xs text-indigo-400 font-bold italic tracking-wide">Searching VMTW database...</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Actions Bar */}
              <div className="px-4 py-2 bg-white border-t border-indigo-50/50 overflow-x-auto no-scrollbar relative">
                <AnimatePresence>
                  {activeQuickAction && (
                    <motion.div 
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 20 }}
                      className="absolute inset-0 z-20 bg-white px-4 py-2 flex items-center gap-2"
                    >
                      <input 
                        autoFocus
                        type="text"
                        value={quickActionContext}
                        onChange={(e) => setQuickActionContext(e.target.value)}
                        placeholder={activeQuickAction.contextPrompt}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            handleSend(`${activeQuickAction.query} Context: ${quickActionContext}`);
                            setActiveQuickAction(null);
                            setQuickActionContext('');
                          }
                          if (e.key === 'Escape') {
                            setActiveQuickAction(null);
                            setQuickActionContext('');
                          }
                        }}
                        className="flex-1 text-[10px] font-bold bg-indigo-50/50 border border-indigo-100 rounded-lg px-3 py-1.5 focus:outline-none focus:border-[#ff9800]"
                      />
                      <button 
                        onClick={() => {
                          handleSend(`${activeQuickAction.query} Context: ${quickActionContext}`);
                          setActiveQuickAction(null);
                          setQuickActionContext('');
                        }}
                        className="p-1.5 bg-[#ff9800] text-white rounded-lg hover:bg-orange-600 transition-all"
                      >
                        <Send size={12} />
                      </button>
                      <button 
                        onClick={() => {
                          setActiveQuickAction(null);
                          setQuickActionContext('');
                        }}
                        className="p-1.5 bg-slate-100 text-slate-400 rounded-lg hover:bg-slate-200 transition-all"
                      >
                        <X size={12} />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex gap-2 min-w-max">
                  {QUICK_ACTIONS.map((action, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        if (action.contextPrompt) {
                          setActiveQuickAction(action);
                        } else {
                          handleSend(action.query);
                        }
                      }}
                      className="flex items-center gap-2 px-3 py-1.5 text-[10px] bg-indigo-50/30 border border-indigo-100/50 rounded-xl hover:border-[#ff9800] hover:bg-orange-50 hover:text-[#1a237e] transition-all whitespace-nowrap group font-bold"
                    >
                      <action.icon size={14} className="text-indigo-300 group-hover:text-[#ff9800] transition-colors" />
                      <span>{action.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Input Area */}
              <div className="p-3 bg-white border-t border-indigo-50/50">
                <form 
                  onSubmit={(e) => { e.preventDefault(); handleSend(); }}
                  className="relative group"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Ask me anything about VMTW..."
                    className="w-full pl-5 pr-14 py-2.5 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:bg-white focus:border-indigo-100 focus:ring-4 focus:ring-indigo-50/50 transition-all text-sm placeholder:text-slate-400 font-medium"
                  />
                  <button
                    type="submit"
                    onClick={(e) => { e.preventDefault(); handleSend(); }}
                    disabled={!input.trim() || isLoading}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 bg-[#1a237e] text-white disabled:bg-slate-200 rounded-xl transition-all shadow-lg shadow-indigo-100 active:scale-95 hover:scale-105 hover:bg-[#283593] z-10 cursor-pointer"
                  >
                    <Send size={16} className={cn(isLoading && "animate-pulse")} />
                  </button>
                </form>
                <div className="mt-1 flex items-center justify-center gap-2">
                  <img 
                    src="https://www.vmtw.in/images/header/logo.png" 
                    alt="VMTW Logo" 
                    className="w-4 h-4 object-contain opacity-50"
                  />
                  <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Official VMTW Assistant</p>
                </div>
              </div>
            </>
          ) : activeTab === 'history' ? (
            /* History Tab Content */
            <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-[#fdfdff] relative">
              {/* Custom Confirmation Overlay */}
              {showClearConfirm && (
                <div className="absolute inset-0 z-20 bg-white/90 backdrop-blur-sm flex items-center justify-center p-8 animate-in fade-in duration-300">
                  <div className="bg-white border-2 border-red-100 p-8 rounded-[2rem] shadow-2xl shadow-red-100/50 text-center space-y-6 max-w-xs">
                    <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto">
                      <Trash2 size={32} />
                    </div>
                    <div className="space-y-2">
                      <h5 className="font-display font-black text-slate-900 text-lg">Clear History?</h5>
                      <p className="text-xs text-slate-500 font-medium leading-relaxed">This will permanently delete all your past conversations. You can't undo this!</p>
                    </div>
                    <div className="flex flex-col gap-3">
                      <button 
                        onClick={clearAllHistory}
                        className="w-full py-3.5 bg-red-500 text-white rounded-2xl text-xs font-black hover:bg-red-600 transition-all shadow-lg shadow-red-200 active:scale-95"
                      >
                        Yes, Clear Everything
                      </button>
                      <button 
                        onClick={() => setShowClearConfirm(false)}
                        className="w-full py-3.5 bg-slate-100 text-slate-600 rounded-2xl text-xs font-black hover:bg-slate-200 transition-all active:scale-95"
                      >
                        No, Keep It
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between mb-4">
                <div className="flex flex-col">
                  <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Past Conversations</h4>
                  <button 
                    onClick={() => setShowClearConfirm(true)}
                    className="flex items-center gap-1.5 text-[9px] text-red-400 font-bold hover:underline mt-1 text-left group"
                  >
                    <Trash2 size={10} className="group-hover:animate-bounce" />
                    Clear All History
                  </button>
                </div>
                <button 
                  onClick={createNewSession}
                  className="flex items-center gap-2 px-3 py-1.5 bg-[#1a237e] text-white rounded-xl text-[10px] font-bold hover:bg-[#283593] transition-all"
                >
                  <Plus size={12} /> New Chat
                </button>
              </div>
              <div className="space-y-3">
                {sessions.map((session) => (
                  <div 
                    key={session.id}
                    onClick={() => { setCurrentSessionId(session.id); setActiveTab('chat'); }}
                    className={cn(
                      "group flex items-center justify-between p-4 rounded-2xl border transition-all cursor-pointer",
                      currentSessionId === session.id 
                        ? "bg-indigo-50 border-indigo-200" 
                        : "bg-white border-indigo-50 hover:border-indigo-200 hover:bg-indigo-50/30"
                    )}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className={cn(
                        "p-2 rounded-xl",
                        currentSessionId === session.id ? "bg-white text-[#1a237e]" : "bg-indigo-50 text-indigo-300"
                      )}>
                        <History size={16} />
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-slate-800 truncate">{session.title}</p>
                        <p className="text-[10px] text-slate-400 font-medium">
                          {new Date(session.timestamp).toLocaleDateString()} · {session.messages.length} messages
                        </p>
                      </div>
                    </div>
                    <button 
                      onClick={(e) => deleteSession(session.id, e)}
                      className="p-2 text-slate-300 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* Info Tab Content */
            <div className="flex-1 overflow-y-auto p-8 space-y-10 bg-white">
              <div className="space-y-6">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Contact Information</h4>
                <div className="grid gap-5">
                  <a 
                    href="https://www.google.com/maps/dir/?api=1&destination=Vignan's+Institute+of+Management+and+Technology+for+Women+Hyderabad" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-start gap-5 p-5 bg-indigo-50/30 rounded-[1.5rem] border border-indigo-100/50 hover:border-[#ff9800] hover:bg-orange-50 transition-all group"
                  >
                    <div className="bg-white p-3 rounded-2xl shadow-sm text-[#1a237e] group-hover:text-[#ff9800] transition-colors">
                      <MapPin size={24} />
                    </div>
                    <div>
                      <p className="text-xs font-black text-slate-900 mb-1.5 uppercase tracking-wide">Campus Address</p>
                      <p className="text-xs text-slate-600 leading-relaxed font-medium">Kondapur (V), Ghatkesar (M), Medchal-Malkajgiri (D), Hyderabad - 501301</p>
                      <p className="text-[10px] text-[#ff9800] font-black mt-2 flex items-center gap-1.5 uppercase tracking-wider">
                        Get Directions <ChevronRight size={12} />
                      </p>
                    </div>
                  </a>
                  <div className="grid grid-cols-1 gap-5">
                    <a 
                      href="tel:+919652910002"
                      className="flex items-start gap-5 p-5 bg-indigo-50/30 rounded-[1.5rem] border border-indigo-100/50 hover:border-[#ff9800] hover:bg-orange-50 transition-all group"
                    >
                      <div className="bg-white p-3 rounded-2xl shadow-sm text-[#1a237e] group-hover:text-[#ff9800] transition-colors">
                        <Phone size={24} />
                      </div>
                      <div>
                        <p className="text-xs font-black text-slate-900 mb-1.5 uppercase tracking-wide">Office Phone</p>
                        <p className="text-xs text-slate-600 font-medium">+91 96529 10002 / 0003</p>
                        <p className="text-[10px] text-[#ff9800] font-black mt-2 flex items-center gap-1.5 uppercase tracking-wider">
                          Call Now <ChevronRight size={12} />
                        </p>
                      </div>
                    </a>
                  </div>
                  <a 
                    href="mailto:info@vmtw.in"
                    className="flex items-start gap-5 p-5 bg-indigo-50/30 rounded-[1.5rem] border border-indigo-100/50 hover:border-[#ff9800] hover:bg-orange-50 transition-all group"
                  >
                    <div className="bg-white p-3 rounded-2xl shadow-sm text-[#1a237e] group-hover:text-[#ff9800] transition-colors">
                      <Mail size={24} />
                    </div>
                    <div>
                      <p className="text-xs font-black text-slate-900 mb-1.5 uppercase tracking-wide">Email Address</p>
                      <p className="text-xs text-slate-600 font-medium">info@vmtw.in</p>
                      <p className="text-[10px] text-[#ff9800] font-black mt-2 flex items-center gap-1.5 uppercase tracking-wider">
                        Send Email <ChevronRight size={12} />
                      </p>
                    </div>
                  </a>
                </div>
              </div>

              <div className="space-y-6">
                <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Quick Links</h4>
                <div className="grid grid-cols-2 gap-4">
                  {[
                    { label: 'Admissions', icon: School },
                    { label: 'Fee Structure', icon: BookOpen },
                    { label: 'Exam Results', icon: Info },
                    { label: 'Faculty', icon: Users },
                    { label: 'Website', icon: Globe },
                  ].map((link, i) => (
                    <button 
                      key={i}
                      onClick={() => handleSend(`Tell me about ${link.label}`)}
                      className="flex items-center justify-between p-4 bg-white border border-indigo-50 rounded-2xl hover:border-[#ff9800] hover:bg-orange-50/30 transition-all group shadow-sm shadow-indigo-50/50"
                    >
                      <div className="flex items-center gap-3">
                        <link.icon size={18} className="text-indigo-200 group-hover:text-[#ff9800] transition-colors" />
                        <span className="text-xs font-bold text-slate-700">{link.label}</span>
                      </div>
                      <ChevronRight size={14} className="text-slate-300 group-hover:text-[#ff9800] transition-colors" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-8 bg-gradient-to-br from-[#1a237e] to-[#3949ab] rounded-[2.5rem] text-white relative overflow-hidden shadow-xl shadow-indigo-100">
                <div className="absolute bottom-0 right-0 w-32 h-32 bg-[#ff9800] rounded-full blur-[60px] opacity-30 -mb-16 -mr-16" />
                <h5 className="font-display font-black text-xl mb-3 relative z-10">Need more help? ✨</h5>
                <p className="text-xs text-indigo-100/80 mb-6 relative z-10 leading-relaxed font-medium">Our AI is learning every day to serve you better. For urgent matters, please call the office directly.</p>
                <div className="flex flex-col gap-3 relative z-10">
                  <a href="tel:+919652910002" className="inline-flex items-center justify-center gap-3 bg-[#ff9800] text-white px-6 py-3 rounded-2xl text-xs font-black hover:bg-orange-500 transition-all shadow-lg shadow-orange-900/20 uppercase tracking-widest">
                    Call Office Now
                  </a>
                  
                  {user ? (
                    <div className="flex flex-col gap-2 pt-4 border-t border-white/10">
                      <p className="text-[10px] text-indigo-200 font-bold uppercase tracking-widest">Admin Session</p>
                      <div className="flex items-center justify-between bg-white/10 p-3 rounded-xl">
                        <div className="flex items-center gap-2">
                          <img src={user.photoURL || ""} alt="" className="w-6 h-6 rounded-full border border-white/20" />
                          <span className="text-[10px] font-bold truncate max-w-[120px]">{user.email}</span>
                        </div>
                        <button 
                          onClick={handleLogout}
                          disabled={isAdminLoading}
                          className="text-[10px] font-black text-[#ff9800] hover:underline flex items-center gap-2"
                        >
                          {isAdminLoading && <Loader2 size={10} className="animate-spin" />}
                          Logout
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button 
                      onClick={handleLogin}
                      disabled={isAdminLoading}
                      className="inline-flex items-center justify-center gap-3 bg-white/10 text-white px-6 py-3 rounded-2xl text-xs font-black hover:bg-white/20 transition-all border border-white/20 uppercase tracking-widest mt-2 disabled:opacity-50"
                    >
                      {isAdminLoading ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Processing...
                        </>
                      ) : (
                        'Admin Login'
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Toggle Button */}
      <motion.button
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.05, rotate: isOpen ? 90 : 0 }}
        whileTap={{ scale: 0.95 }}
        className={cn(
          "w-20 h-20 rounded-[2.5rem] shadow-[0_20px_50px_rgba(26,35,126,0.4)] flex items-center justify-center transition-all duration-500 group relative overflow-hidden border-4 border-white",
          isOpen ? "bg-slate-900 text-white" : "bg-white text-[#1a237e]"
        )}
      >
        <AnimatePresence mode="wait">
          {isOpen ? (
            <motion.div
              key="close"
              initial={{ opacity: 0, rotate: -90 }}
              animate={{ opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, rotate: 90 }}
              transition={{ duration: 0.2 }}
            >
              <X size={36} />
            </motion.div>
          ) : (
            <motion.div
              key="open"
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.5 }}
              className="relative w-14 h-14 flex items-center justify-center"
            >
              {/* Robot Creature Background */}
              <div className="absolute inset-0 bg-indigo-50 rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                <Bot size={40} className="text-indigo-200 animate-pulse" />
              </div>
              
              <div className="relative z-10 flex items-center justify-center w-full h-full">
                <img 
                  src="https://www.vmtw.in/images/header/logo.png" 
                  alt="VMTW Logo" 
                  className="w-10 h-10 object-contain"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "https://ui-avatars.com/api/?name=VMTW&background=1a237e&color=fff";
                  }}
                />
                {/* Small Robot Creature Overlay */}
                <motion.div 
                  className="absolute -bottom-1 -right-1 bg-[#1a237e] text-white p-1 rounded-lg shadow-lg border-2 border-white"
                  animate={{ 
                    y: [0, -4, 0],
                    rotate: [0, 5, -5, 0]
                  }}
                  transition={{ 
                    duration: 2, 
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                >
                  <Bot size={14} />
                </motion.div>
                
                <div className="absolute -top-1 -left-1 bg-[#ff9800] text-white p-1 rounded-full shadow-lg">
                  <Sparkles size={10} fill="currentColor" />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        
        {/* Animated Rings */}
        {!isOpen && (
          <>
            <div className="absolute inset-0 border-2 border-indigo-100 rounded-[2.5rem] animate-ping opacity-20" />
            <div className="absolute inset-0 border-2 border-indigo-200 rounded-[2.5rem] animate-pulse opacity-10" />
          </>
        )}
        
        {/* Glow effect */}
        {!isOpen && (
          <div className="absolute -inset-4 bg-indigo-400/20 blur-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-700" />
        )}
      </motion.button>
    </div>
  );
};
