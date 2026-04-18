import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, UploadSimple, Image as ImageIcon, Sparkle, CheckCircle, WarningCircle, Code } from '@phosphor-icons/react';
import { uploadToSecureOSS, extractIdentityFeatures, saveCharacterToDB } from '../api/neoaiService';

export default function CreateCharacterPage() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  
  const [status, setStatus] = useState('idle'); // idle | uploading | extracting | success | error
  const [errorMsg, setErrorMsg] = useState('');
  
  const [createdCharacter, setCreatedCharacter] = useState(null);

  const handleFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    // Size check
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Image size must be less than 10MB.');
      return;
    }
    
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setErrorMsg('');
    setStatus('idle');
  };

  const handleCreate = async () => {
    if (!selectedFile) return;
    
    try {
      setErrorMsg('');
      setStatus('uploading');
      
      // 1. Upload to Isolated Secure OSS (No public face access)
      const secureOssUrl = await uploadToSecureOSS(selectedFile);
      
      setStatus('extracting');
      // 2. Extract semantic features via NeoDomain AI Proxy
      const identityFeatures = await extractIdentityFeatures(secureOssUrl);
      
      setStatus('saving');
      // 3. Save purely semantic JSON to database
      const dbCharacter = await saveCharacterToDB({
        user_id: 'temp_user_token_123', // In final version, read from Auth context
        photo_url: secureOssUrl,
        identity_features: identityFeatures
      });
      
      setCreatedCharacter(dbCharacter);
      setStatus('success');
      
    } catch (err) {
      console.error(err);
      setStatus('error');
      setErrorMsg(err.message === 'MISSING_GLOBAL_PROXY_ACCOUNT' 
        ? 'NeoDomain System Proxy Account is missing. Please contact admin.' 
        : 'Failed to create character. Please try again.');
    }
  };

  return (
    <div className="min-h-screen bg-black text-white p-6 pb-24 md:p-12 overflow-y-auto">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-10">
          <button 
            onClick={() => navigate(-1)}
            className="p-2 rounded-full hover:bg-zinc-900 transition-colors"
          >
            <ArrowLeft size={24} className="text-zinc-400" />
          </button>
          <div>
            <h1 className="text-3xl font-medium" style={{ fontFamily: "'Crimson Pro', serif" }}>Create Identity</h1>
            <p className="text-sm text-zinc-500 mt-1">Extract semantic features safely without retaining personal images.</p>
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
              <div><span className="text-blue-400">ID:</span> {createdCharacter?.id}</div>
              <div className="mt-2"><span className="text-amber-400">Features:</span></div>
              <ul className="list-disc leading-relaxed pl-5 mt-1">
                {createdCharacter?.identity_features.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>

            <button 
              onClick={() => {
                setSelectedFile(null);
                setPreviewUrl(null);
                setStatus('idle');
              }}
              className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-medium transition-colors"
            >
              Create Another
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Left: Uploader */}
            <div className="space-y-4">
              <h3 className="text-lg font-medium text-zinc-200">Portrait Source</h3>
              
              <div 
                onClick={() => fileInputRef.current?.click()}
                className={`aspect-[3/4] rounded-3xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all overflow-hidden relative ${
                  previewUrl ? 'border-zinc-700 bg-zinc-900' : 'border-zinc-800 bg-zinc-950 hover:border-blue-500/50 hover:bg-blue-500/5'
                }`}
              >
                {previewUrl ? (
                  <>
                    <img src={previewUrl} alt="Preview" className="w-full h-full object-cover opacity-80" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                      <span className="px-4 py-2 bg-white text-black text-sm font-medium rounded-full">Change Image</span>
                    </div>
                  </>
                ) : (
                  <div className="text-center p-6 text-zinc-500">
                    <UploadSimple size={48} className="mx-auto mb-4 opacity-50" />
                    <p className="font-medium text-zinc-300">Click to upload photo</p>
                    <p className="text-xs mt-2">JPG, PNG up to 10MB</p>
                  </div>
                )}
                <input 
                  ref={fileInputRef}
                  type="file" 
                  accept="image/jpeg, image/png, image/webp" 
                  className="hidden" 
                  onChange={handleFileSelect}
                />
              </div>
            </div>

            {/* Right: Actions / Info */}
            <div className="space-y-6">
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
                    <h4 className="text-sm font-medium text-zinc-200">AI Logic Extraction</h4>
                    <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
                      NeoAI scans and breaks down visual identifiers into pure text semantics (e.g. "dark hair", "slender face").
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
                {status === 'idle' && 'Extract Identity'}
                {status === 'uploading' && 'Secure Upload...'}
                {status === 'extracting' && 'AI Extraction...'}
                {status === 'saving' && 'Finalizing...'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
