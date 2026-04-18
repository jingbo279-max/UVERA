import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, UploadSimple, Image as ImageIcon, Sparkle, CheckCircle, WarningCircle, Code, Camera, Images, ArrowClockwise } from '@phosphor-icons/react';
import { uploadToSecureOSS, saveCharacterToDB } from '../api/neoaiService';
import { supabase } from '../api/supabaseClient';

export default function CreateCharacterPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  
  const [inputMode, setInputMode] = useState('upload'); // 'upload' | 'camera'
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  
  const [status, setStatus] = useState('idle'); // idle | uploading | saving | success | error
  const [errorMsg, setErrorMsg] = useState('');
  const [cameraError, setCameraError] = useState('');
  
  const [createdCharacter, setCreatedCharacter] = useState(null);

  // === Camera Logic ===
  const startCamera = async () => {
    try {
      if (streamRef.current) stopCamera();
      
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraError('');
    } catch (err) {
      console.error(err);
      setCameraError('Camera access denied or unavailable.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const capturePhoto = (e) => {
    e.stopPropagation(); // Prevent bubbling if container has onClick
    if (!videoRef.current || !canvasRef.current) return;
    
    requestAnimationFrame(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      
      canvas.toBlob((blob) => {
        if (!blob) return;
        const file = new File([blob], `photo_${Date.now()}.jpg`, { type: 'image/jpeg' });
        setSelectedFile(file);
        setPreviewUrl(URL.createObjectURL(file));
        setErrorMsg('');
        setStatus('idle');
        stopCamera();
      }, 'image/jpeg', 0.9);
    });
  };

  useEffect(() => {
    if (inputMode === 'camera' && !previewUrl && status === 'idle') {
      startCamera();
    } else {
      stopCamera();
    }
    
    // Cleanup on unmount
    return () => {
      stopCamera();
    };
  }, [inputMode, previewUrl, status]);
  // === End Camera Logic ===

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Image size must be less than 10MB.');
      return;
    }
    
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setErrorMsg('');
    setStatus('idle');
  };

  const handleRetake = (e) => {
    e.stopPropagation();
    setSelectedFile(null);
    setPreviewUrl(null);
    setStatus('idle');
  };

  const handleCreate = async () => {
    if (!selectedFile) return;
    
    try {
      setErrorMsg('');
      setStatus('uploading');
      
      const secureOssUrl = await uploadToSecureOSS(selectedFile);
      
      setStatus('saving');
      
      // Get real user ID from Supabase auth session
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      
      if (!userId) {
        // Not logged in — skip DB save, show success with upload URL only
        setCreatedCharacter({ photoUrl: secureOssUrl, characterId: '(not saved — login required)' });
        setStatus('success');
        return;
      }
      
      const dbCharacter = await saveCharacterToDB({
        user_id: userId,
        photo_url: secureOssUrl
      });
      
      setCreatedCharacter(dbCharacter);
      setStatus('success');
      
    } catch (err) {
      console.error(err);
      setStatus('error');
      setErrorMsg(err.message || 'Failed to create character. Please try again.');
    }
  };

  return (
    <div className="w-screen min-h-screen bg-black text-white p-6 pb-24 md:p-12 overflow-x-hidden overflow-y-auto relative left-0 top-0">
      <div className="w-full max-w-[896px] mx-auto">
        {/* Header */}
        <div className="flex items-center gap-6 mb-12">
          <button 
            onClick={() => navigate(-1)}
            className="p-3 rounded-full hover:bg-zinc-900 transition-colors border border-transparent hover:border-zinc-800"
          >
            <ArrowLeft size={28} className="text-zinc-400" />
          </button>
          <div>
            <h1 className="text-5xl md:text-6xl font-semibold tracking-tight" style={{ fontFamily: "'Crimson Pro', serif" }}>Create Identity</h1>
            <p className="text-base text-zinc-400 mt-2 font-medium">Extract semantic features safely without retaining personal images.</p>
          </div>
        </div>

        {/* Status Layout */}
        {status === 'success' ? (
          <div className="bg-zinc-900 border border-emerald-500/30 rounded-3xl p-8 text-center space-y-6">
            <div className="w-20 h-20 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto text-emerald-400">
              <CheckCircle size={40} weight="fill" />
            </div>
            <div>
              <h2 className="text-2xl font-semibold mb-2">Character Registered</h2>
              <p className="text-zinc-400 text-sm">Semantic extraction complete. Ready for video generation.</p>
            </div>
            
            <div className="bg-black/50 rounded-xl p-4 text-left font-mono text-xs text-zinc-300 border border-zinc-800">
              <div className="flex items-center gap-2 mb-3 text-zinc-500 pb-2 border-b border-zinc-800">
                <Code size={16} /> Data Snapshot
              </div>
              <div><span className="text-blue-400">ID:</span> {createdCharacter?.characterId || createdCharacter?.id}</div>
              <div className="mt-2"><span className="text-amber-400">Photo URL:</span></div>
              <div className="truncate text-zinc-400 max-w-xs">{createdCharacter?.photoUrl || createdCharacter?.photo_url}</div>
              <div className="mt-2 text-emerald-500/70">✔ Ready for screenwriter & video tasks</div>
            </div>

            <div className="flex gap-4 items-center justify-center pt-4">
              <button 
                onClick={() => {
                  setSelectedFile(null);
                  setPreviewUrl(null);
                  setStatus('idle');
                }}
                className="px-6 py-3 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-medium transition-colors"
              >
                Create Another
              </button>
              <button 
                onClick={() => navigate('/')}
                className="px-8 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 text-white rounded-xl font-medium shadow-lg shadow-blue-500/20 transition-all flex items-center gap-2"
              >
                Start Creating <ArrowRight size={18} />
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 w-full">
            {/* Left: Source */}
            <div className="flex flex-col min-w-0 w-full">
              <h3 className="text-lg font-medium text-zinc-200 mb-4">Portrait Source</h3>
              
              {/* Segmented Controls */}
              <div className="flex bg-zinc-900 rounded-xl p-1 mb-4 border border-zinc-800">
                <button 
                  onClick={() => { setInputMode('upload'); handleRetake(new Event('click')); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-lg transition-colors ${inputMode === 'upload' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                  <Images size={18} /> Upload Image
                </button>
                <button 
                  onClick={() => { setInputMode('camera'); handleRetake(new Event('click')); }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded-lg transition-colors ${inputMode === 'camera' ? 'bg-zinc-800 text-white shadow-sm' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                  <Camera size={18} /> Take Photo
                </button>
              </div>

              {/* Viewport */}
              <div 
                onClick={() => {
                  if (inputMode === 'upload' && !previewUrl) {
                    fileInputRef.current?.click();
                  }
                }}
                className={`aspect-[3/4] rounded-3xl flex flex-col items-center justify-center cursor-pointer transition-all overflow-hidden relative ${
                  previewUrl || inputMode === 'camera' ? 'border-zinc-700 bg-zinc-900 border-0' : 'border-2 border-dashed border-zinc-800 bg-zinc-950 hover:border-blue-500/50 hover:bg-blue-500/5'
                }`}
              >
                {/* 1. Preview State (Both Modes) */}
                {previewUrl && (
                  <>
                    <img src={previewUrl} alt="Preview" className="w-full h-full object-cover opacity-80" />
                    
                    {inputMode === 'upload' ? (
                      <div className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                        <span className="px-4 py-2 bg-white text-black text-sm font-medium rounded-full">Change Image</span>
                      </div>
                    ) : (
                      <div className="absolute bottom-6 inset-x-0 flex justify-center">
                        <button 
                          onClick={handleRetake}
                          className="flex items-center gap-2 bg-black/60 backdrop-blur-md hover:bg-black/80 text-white px-5 py-3 rounded-full text-sm font-medium transition-colors border border-white/10 shadow-xl"
                        >
                          <ArrowClockwise size={18} /> Retake Photo
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* 2. Upload Idle State */}
                {!previewUrl && inputMode === 'upload' && (
                  <div className="text-center p-6 text-zinc-500">
                    <UploadSimple size={48} className="mx-auto mb-4 opacity-50" />
                    <p className="font-medium text-zinc-300">Click to browse library</p>
                    <p className="text-xs mt-2">JPG, PNG up to 10MB</p>
                  </div>
                )}

                {/* 3. Camera Live State */}
                {!previewUrl && inputMode === 'camera' && (
                  <>
                    <video 
                      ref={videoRef} 
                      autoPlay 
                      playsInline 
                      muted 
                      className={`w-full h-full object-cover ${cameraError ? 'hidden' : 'block scale-x-[-1]'}`} // Flip horizontally as mirror
                    />
                    
                    {cameraError ? (
                      <div className="text-center p-6 text-zinc-500">
                        <WarningCircle size={48} className="mx-auto mb-4 opacity-50 text-red-400" />
                        <p className="text-sm text-red-400 max-w-[200px]">{cameraError}</p>
                      </div>
                    ) : (
                      <div className="absolute bottom-6 inset-x-0 flex justify-center">
                        {/* Shutter Button */}
                        <button 
                          onClick={capturePhoto} 
                          className="w-16 h-16 rounded-full border-4 border-white bg-white/20 backdrop-blur-md hover:bg-white/40 transition-colors shadow-xl"
                          aria-label="Take Photo"
                        />
                      </div>
                    )}
                  </>
                )}

                <input 
                  ref={fileInputRef}
                  type="file" 
                  accept="image/jpeg, image/png, image/webp" 
                  className="hidden" 
                  onChange={handleFileSelect}
                />
                <canvas ref={canvasRef} className="hidden" />
              </div>
            </div>

            {/* Right: Actions / Info */}
            <div className="space-y-6 min-w-0 w-full">
              <h3 className="text-lg font-medium text-zinc-200">Configuration</h3>
              
              <div className="bg-zinc-900 rounded-2xl p-6 border border-zinc-800 space-y-4">
                <div className="flex gap-4 items-start">
                  <div className="w-10 h-10 rounded-full bg-blue-500/10 text-blue-400 flex items-center justify-center shrink-0">
                    <ImageIcon size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-zinc-200">Data Isolation</h4>
                    <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                      Your photo original is secured and isolated immediately after upload. Only semantic text is used moving forward.
                    </p>
                  </div>
                </div>
                
                <div className="flex gap-4 items-start">
                  <div className="w-10 h-10 rounded-full bg-purple-500/10 text-purple-400 flex items-center justify-center shrink-0">
                    <Sparkle size={20} />
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-zinc-200">Seamless Backend Handover</h4>
                    <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                      NeoAI processes your identity securely via Edge functions.
                    </p>
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div className="bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl p-4 text-sm flex items-start gap-3">
                  <WarningCircle size={20} className="shrink-0 mt-0.5" />
                  <p>{errorMsg}</p>
                </div>
              )}

              <button
                onClick={handleCreate}
                disabled={!selectedFile || status !== 'idle'}
                className="w-full h-14 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl font-medium text-lg shadow-lg flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {status === 'idle' && 'Upload & Create Character'}
                {status === 'uploading' && 'Secure Upload...'}
                {status === 'saving' && 'Syncing Edge Function...'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
