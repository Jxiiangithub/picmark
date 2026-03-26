
import React, { useRef, useState, useEffect, useCallback } from 'react';
import { ToolType, Annotation } from '../types';
import { 
  MousePointer2, Square, ArrowUpRight, Ghost, Palette, 
  Type as TypeIcon, AlignLeft, AlignCenter, AlignRight, Bold, Undo2, Redo2,
  Minus, Triangle, Circle, X, Type, RectangleHorizontal, Grid3X3, Droplets
} from 'lucide-react';

interface ToolbarProps {
  activeTool: ToolType;
  onToolChange: (tool: ToolType) => void;
  defaultProps: any;
  setDefaultProps: (props: any) => void;
  selectedAnnotation: Annotation | null;
  onUpdateAnnotation: (updates: Partial<Annotation>) => void;
  onCommitHistory: () => void;
  canUndo: boolean;
  onUndo: () => void;
  canRedo: boolean;
  onRedo: () => void;
}

const tools: { id: ToolType; icon: React.ReactNode; label: string }[] = [
  { id: 'select', icon: <MousePointer2 size={18} />, label: '选择' },
  { id: 'rect', icon: <Square size={18} />, label: '矩形' },
  { id: 'circle', icon: <Circle size={18} />, label: '圆形' },
  { id: 'triangle', icon: <Triangle size={18} />, label: '三角形' },
  { id: 'line', icon: <Minus size={18} />, label: '横线' },
  { id: 'arrow', icon: <ArrowUpRight size={18} />, label: '箭头' },
  { id: 'text', icon: <TypeIcon size={18} />, label: '文字' },
  { id: 'blur', icon: <Ghost size={18} />, label: '模糊' },
];

const presetColors = ['#ff4d4f', '#52c41a', '#1890ff', '#fadb14', '#000000', '#ffffff', '#722ed1', '#eb2f96'];

const hexToRgb = (hex: string) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result ? {
    r: parseInt(result[1], 16),
    g: parseInt(result[2], 16),
    b: parseInt(result[3], 16)
  } : { r: 255, g: 0, b: 0 };
};

const rgbToHex = (r: number, g: number, b: number) => {
  const clamp = (val: number) => Math.max(0, Math.min(255, val));
  return "#" + ((1 << 24) + (clamp(r) << 16) + (clamp(g) << 8) + clamp(b)).toString(16).slice(1).toUpperCase();
};

const rgbToHsv = (r: number, g: number, b: number) => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s, v = max;
  const d = max - min;
  s = max === 0 ? 0 : d / max;
  if (max !== min) {
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h: h * 360, s: s * 100, v: v * 100 };
};

const hsvToRgb = (h: number, s: number, v: number) => {
  h /= 360; s /= 100; v /= 100;
  let r = 0, g = 0, b = 0;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: r = v; g = t; b = p; break;
    case 1: r = q; g = v; b = p; break;
    case 2: r = p; g = v; b = t; break;
    case 3: r = p; g = q; b = v; break;
    case 4: r = t; g = p; b = q; break;
    case 5: r = v; g = p; b = q; break;
  }
  return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
};

const ColorWheelPicker: React.FC<{ 
  color: string; 
  onChange: (color: string, isContinuous?: boolean) => void; 
  onStartChange?: () => void;
  onClose: () => void; 
}> = ({ color, onChange, onStartChange, onClose }) => {
  const [localHex, setLocalHex] = useState(color);
  const hsvRef = useRef(rgbToHsv(hexToRgb(color).r, hexToRgb(color).g, hexToRgb(color).b));
  const [displayHsv, setDisplayHsv] = useState(hsvRef.current);
  const isInternalUpdate = useRef(false);

  const hueRingRef = useRef<HTMLDivElement>(null);
  const svSquareRef = useRef<HTMLDivElement>(null);
  const rectCache = useRef<DOMRect | null>(null);
  const [isDraggingHue, setIsDraggingHue] = useState(false);
  const [isDraggingSV, setIsDraggingSV] = useState(false);

  useEffect(() => {
    setLocalHex(color);
    if (isInternalUpdate.current) {
      isInternalUpdate.current = false;
      return;
    }
    const rgb = hexToRgb(color);
    const newHsv = rgbToHsv(rgb.r, rgb.g, rgb.b);
    hsvRef.current = newHsv;
    setDisplayHsv({ ...newHsv });
  }, [color]);

  const updateColor = useCallback((isContinuous: boolean = true) => {
    isInternalUpdate.current = true;
    const rgb = hsvToRgb(hsvRef.current.h, hsvRef.current.s, hsvRef.current.v);
    const newHex = rgbToHex(rgb.r, rgb.g, rgb.b);
    setLocalHex(newHex);
    setDisplayHsv({ ...hsvRef.current });
    onChange(newHex, isContinuous);
  }, [onChange]);

  const handleHueMove = useCallback((clientX: number, clientY: number) => {
    const rect = rectCache.current || hueRingRef.current?.getBoundingClientRect();
    if (!rect) return;
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const x = clientX - centerX;
    const y = clientY - centerY;
    const angle = (Math.atan2(y, x) * 180 / Math.PI + 450) % 360;
    
    hsvRef.current.h = angle;
    updateColor(true);
  }, [updateColor]);

  const handleSVMove = useCallback((clientX: number, clientY: number) => {
    const rect = rectCache.current || svSquareRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
    
    hsvRef.current.s = (x / rect.width) * 100;
    hsvRef.current.v = (1 - y / rect.height) * 100;
    updateColor(true);
  }, [updateColor]);

  const handleRgbChange = (part: 'r' | 'g' | 'b', val: string) => {
    const num = parseInt(val) || 0;
    const currentRgb = hexToRgb(localHex);
    currentRgb[part] = Math.max(0, Math.min(255, num));
    const newHex = rgbToHex(currentRgb.r, currentRgb.g, currentRgb.b);
    setLocalHex(newHex);
    
    const newHsv = rgbToHsv(currentRgb.r, currentRgb.g, currentRgb.b);
    hsvRef.current = newHsv;
    setDisplayHsv({ ...newHsv });
    onChange(newHex, false);
  };

  const currentRgb = hexToRgb(localHex);

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (isDraggingHue) handleHueMove(e.clientX, e.clientY);
      else if (isDraggingSV) handleSVMove(e.clientX, e.clientY);
    };
    const handleGlobalMouseUp = () => {
      if (isDraggingHue || isDraggingSV) {
        const rgb = hsvToRgb(hsvRef.current.h, hsvRef.current.s, hsvRef.current.v);
        onChange(rgbToHex(rgb.r, rgb.g, rgb.b), true); 
      }
      setIsDraggingHue(false);
      setIsDraggingSV(false);
      rectCache.current = null;
    };
    if (isDraggingHue || isDraggingSV) {
      window.addEventListener('mousemove', handleGlobalMouseMove);
      window.addEventListener('mouseup', handleGlobalMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [isDraggingHue, isDraggingSV, handleHueMove, handleSVMove, onChange]);

  return (
    <div className="absolute top-full left-0 mt-4 p-6 bg-white rounded-[32px] shadow-[0_40px_100px_-20px_rgba(0,0,0,0.25)] border border-slate-100 w-[480px] z-[100] animate-in slide-in-from-top-4 duration-500 pointer-events-auto select-none">
      <div className="flex items-center justify-end mb-4 px-2">
        <button onClick={onClose} className="text-slate-300 hover:text-slate-500 transition-colors"><X size={22} /></button>
      </div>
      <div className="flex items-center gap-8">
        <div className="relative w-52 h-52 flex-shrink-0 flex items-center justify-center">
          <div ref={hueRingRef} className="absolute inset-0 rounded-full cursor-crosshair overflow-hidden" style={{ background: 'conic-gradient(from 0deg, red, #ff0, #0f0, #0ff, #00f, #f0f, red)' }} onMouseDown={(e) => { e.preventDefault(); onStartChange?.(); rectCache.current = hueRingRef.current?.getBoundingClientRect() || null; setIsDraggingHue(true); handleHueMove(e.clientX, e.clientY); }}>
             <div className="absolute inset-[28px] bg-white rounded-full pointer-events-none shadow-inner" />
          </div>
          <div ref={svSquareRef} className="w-[80px] h-[80px] cursor-crosshair overflow-visible pointer-events-auto relative rounded-sm" style={{ backgroundColor: `hsl(${displayHsv.h}, 100%, 50%)`, backgroundImage: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)` }} onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); onStartChange?.(); rectCache.current = svSquareRef.current?.getBoundingClientRect() || null; setIsDraggingSV(true); handleSVMove(e.clientX, e.clientY); }}>
            <div className="absolute w-7 h-7 -ml-3.5 -mt-3.5 rounded-full border-[4px] border-white shadow-[0_4px_15px_rgba(0,0,0,0.4),0_0_0_1px_rgba(0,0,0,0.05)] pointer-events-none transition-transform duration-100 z-20" style={{ left: `${displayHsv.s}%`, top: `${100 - displayHsv.v}%`, backgroundColor: localHex, transform: isDraggingSV ? 'scale(1.15)' : 'scale(1)' }} />
          </div>
          <div className="absolute w-7 h-7 -ml-3.5 -mt-3.5 top-1/2 left-1/2 pointer-events-none z-10" style={{ transform: `rotate(${(displayHsv.h + 270) % 360}deg) translate(90px) rotate(-${(displayHsv.h + 270) % 360}deg)` }}>
            <div className="w-full h-full bg-white rounded-full border-[4px] border-white shadow-[0_4px_15px_rgba(0,0,0,0.3)] flex items-center justify-center overflow-hidden">
               <div className="w-full h-full" style={{ backgroundColor: `hsl(${displayHsv.h}, 100%, 50%)` }} />
            </div>
          </div>
        </div>
        <div className="flex-1 flex flex-col gap-3 pr-2">
          <div className="flex items-center bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 transition-all focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100">
            <span className="text-[11px] font-black text-slate-300 w-12 tracking-wider">HEX</span>
            <div className="flex items-center w-full">
              <span className="text-base font-mono font-bold text-slate-400 mr-1">#</span>
              <input type="text" maxLength={6} value={localHex.replace('#', '').toUpperCase()} onChange={(e) => { const val = e.target.value.replace(/[^0-9A-Fa-f]/g, ''); const newHex = '#' + val; setLocalHex(newHex); if (val.length === 6) onChange(newHex, false); }} className="bg-transparent text-base font-mono font-bold text-slate-600 outline-none w-full uppercase" />
            </div>
          </div>
          <div className="flex items-center bg-slate-50 border border-slate-100 rounded-2xl px-5 py-4 transition-all focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100">
            <span className="text-[11px] font-black text-slate-300 w-12 tracking-wider">RGB</span>
            <div className="flex items-center gap-1.5 w-full font-mono font-bold text-base text-slate-500">
              <input className="bg-transparent outline-none w-10 text-slate-600 text-center" value={currentRgb.r} onChange={(e) => handleRgbChange('r', e.target.value)} />
              <span className="opacity-30">,</span>
              <input className="bg-transparent outline-none w-10 text-slate-600 text-center" value={currentRgb.g} onChange={(e) => handleRgbChange('g', e.target.value)} />
              <span className="opacity-30">,</span>
              <input className="bg-transparent outline-none w-10 text-slate-600 text-center" value={currentRgb.b} onChange={(e) => handleRgbChange('b', e.target.value)} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const Toolbar: React.FC<ToolbarProps> = ({ 
  activeTool, onToolChange, defaultProps, setDefaultProps, 
  selectedAnnotation, onUpdateAnnotation, onCommitHistory, canUndo, onUndo, canRedo, onRedo
}) => {
  const currentProps = selectedAnnotation || defaultProps;
  const isBlurMode = activeTool === 'blur' || (selectedAnnotation && selectedAnnotation.type === 'blur');
  const isTextMode = activeTool === 'text' || (selectedAnnotation && selectedAnnotation.type === 'text');
  
  const [showColorPicker, setShowColorPicker] = useState(false);
  const colorPickerRef = useRef<HTMLDivElement>(null);

  // 核心逻辑：色板控制目标
  const activeColorTarget = (isTextMode && currentProps.fill) ? 'fill' : 'color';
  const currentColor = currentProps[activeColorTarget] || currentProps.color;

  const [lastCustomColor, setLastCustomColor] = useState<string | null>(null);
  const isPresetColor = presetColors.some(c => c.toUpperCase() === currentColor.toUpperCase());

  useEffect(() => {
    if (!isPresetColor) {
      setLastCustomColor(currentColor);
    }
  }, [currentColor, isPresetColor]);

  const handlePropChange = (key: string, value: any, isContinuous: boolean = false) => {
    if (!isContinuous && selectedAnnotation) onCommitHistory();
    setDefaultProps({ ...defaultProps, [key]: value });
    if (selectedAnnotation) {
      onUpdateAnnotation({ [key]: value });
    }
  };

  const handleColorChange = (color: string, isContinuous: boolean = false) => {
    handlePropChange(activeColorTarget, color, isContinuous);
  };

  // 修复背景块切换逻辑
  const toggleTextBackground = () => {
    if (selectedAnnotation) onCommitHistory();
    
    if (!currentProps.fill) {
      // 开启背景：fill 承接原文字色，文字变白
      const updates = { fill: currentProps.color, color: '#ffffff' };
      if (selectedAnnotation) onUpdateAnnotation(updates);
      setDefaultProps({ ...defaultProps, ...updates });
    } else {
      // 关闭背景：文字承接原背景色（全白则回退红），fill 透明
      const newColor = currentProps.fill === '#ffffff' ? '#ff4d4f' : currentProps.fill;
      const updates = { fill: undefined, color: newColor };
      if (selectedAnnotation) onUpdateAnnotation(updates);
      setDefaultProps({ ...defaultProps, ...updates });
    }
  };

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (colorPickerRef.current && !colorPickerRef.current.contains(event.target as Node)) {
        setShowColorPicker(false);
      }
    };
    if (showColorPicker) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showColorPicker]);

  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-3 z-30 w-fit pointer-events-none">
      <div className="flex items-center gap-0.5 p-1.5 bg-white rounded-full shadow-[0_12px_45px_rgba(0,0,0,0.12)] border border-slate-200 pointer-events-auto">
        {tools.map((tool) => (
          <button key={tool.id} title={tool.label} onClick={() => onToolChange(tool.id)} className={`p-2 rounded-full transition-all flex items-center justify-center flex-shrink-0 ${activeTool === tool.id ? 'bg-blue-600 text-white shadow-lg shadow-blue-200' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'}`}>
            <div className="flex-shrink-0">{tool.icon}</div>
          </button>
        ))}
        <div className="w-px h-5 bg-slate-100 mx-2 flex-shrink-0" />
        <div className="flex items-center gap-0.5 pr-1">
          <button onClick={onUndo} disabled={!canUndo} className={`p-2 rounded-full transition-all flex items-center justify-center flex-shrink-0 ${canUndo ? 'text-slate-600 hover:bg-slate-50 active:scale-95' : 'text-slate-200 cursor-not-allowed'}`} title="撤销 (Ctrl+Z)">
            <Undo2 size={18} />
          </button>
          <button onClick={onRedo} disabled={!canRedo} className={`p-2 rounded-full transition-all flex items-center justify-center flex-shrink-0 ${canRedo ? 'text-slate-600 hover:bg-slate-50 active:scale-95' : 'text-slate-200 cursor-not-allowed'}`} title="重做 (Ctrl+Y)">
            <Redo2 size={18} />
          </button>
        </div>
      </div>

      {(activeTool !== 'select' || selectedAnnotation) && (
        <div className="flex items-center gap-6 px-6 py-1.5 bg-white rounded-full shadow-[0_20px_60px_rgba(0,0,0,0.1)] border border-slate-200 animate-in fade-in zoom-in-95 duration-300 pointer-events-auto min-w-max">
          
          {/* 正常非模糊模式：显示颜色选择器 */}
          {!isBlurMode && (
            <div className="flex items-center gap-3" ref={colorPickerRef}>
              <div className="flex items-center gap-2">
                <div className="relative flex items-center">
                  <button 
                    onClick={() => setShowColorPicker(!showColorPicker)} 
                    className={`p-2 rounded-xl transition-all ${showColorPicker ? 'bg-slate-100 text-blue-600' : 'text-slate-400 hover:bg-slate-50'}`}
                  >
                    <Palette size={18} />
                  </button>
                  
                  {showColorPicker && (
                    <ColorWheelPicker 
                      color={currentColor} 
                      onStartChange={() => selectedAnnotation && onCommitHistory()} 
                      onChange={handleColorChange} 
                      onClose={() => setShowColorPicker(false)} 
                    />
                  )}
                </div>
                {lastCustomColor && (
                  <button 
                    onClick={() => handleColorChange(lastCustomColor)} 
                    className={`w-6 h-6 rounded-full border border-black/5 transition-all active:scale-90 hover:scale-125 animate-in fade-in zoom-in-50 duration-200 origin-left ${currentColor.toUpperCase() === lastCustomColor.toUpperCase() ? 'ring-2 ring-blue-500 ring-offset-2 scale-110 shadow-md' : ''}`} 
                    style={{ backgroundColor: lastCustomColor }} 
                    title={`自定义选色: ${lastCustomColor}`} 
                  />
                )}
              </div>
              <div className="flex gap-2 pl-3 border-l border-slate-100">
                {presetColors.map(c => (
                  <button 
                    key={c} 
                    onClick={() => handleColorChange(c)} 
                    className={`w-6 h-6 rounded-full border border-black/5 transition-transform active:scale-90 hover:scale-125 ${currentColor.toUpperCase() === c.toUpperCase() ? 'ring-2 ring-blue-500 ring-offset-2 scale-110' : ''}`} 
                    style={{ backgroundColor: c }} 
                  />
                ))}
              </div>
            </div>
          )}

          {/* 模糊模式专属配置：效果、形状、强度 */}
          {isBlurMode && (
            <div className="flex items-center gap-6">
              {/* 效果切换：模糊 vs 马赛克 */}
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-black text-slate-400 whitespace-nowrap tracking-widest uppercase">效果</span>
                <div className="flex items-center bg-slate-50 rounded-xl p-0.5">
                  <button onClick={() => handlePropChange('blurType', 'gaussian')} className={`p-1.5 rounded-lg transition-all flex items-center gap-1.5 ${currentProps.blurType === 'gaussian' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}>
                    <Droplets size={16}/>
                    <span className="text-[10px] font-bold">高斯</span>
                  </button>
                  <button onClick={() => handlePropChange('blurType', 'pixelate')} className={`p-1.5 rounded-lg transition-all flex items-center gap-1.5 ${currentProps.blurType === 'pixelate' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}>
                    <Grid3X3 size={16}/>
                    <span className="text-[10px] font-bold">马赛克</span>
                  </button>
                </div>
              </div>

              {/* 形状切换：矩形 vs 圆形 */}
              <div className="flex items-center gap-2 border-l border-slate-100 pl-6">
                <span className="text-[11px] font-black text-slate-400 whitespace-nowrap tracking-widest uppercase">形状</span>
                <div className="flex items-center bg-slate-50 rounded-xl p-0.5">
                  <button onClick={() => handlePropChange('blurShape', 'rect')} className={`p-1.5 rounded-lg transition-all ${currentProps.blurShape === 'rect' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`} title="矩形区域">
                    <Square size={16}/>
                  </button>
                  <button onClick={() => handlePropChange('blurShape', 'circle')} className={`p-1.5 rounded-lg transition-all ${currentProps.blurShape === 'circle' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`} title="圆形区域">
                    <Circle size={16}/>
                  </button>
                </div>
              </div>

              {/* 强度滑块 */}
              <div className="flex items-center gap-4 border-l border-slate-100 pl-6">
                <span className="text-[11px] font-black text-slate-400 whitespace-nowrap tracking-widest uppercase">强度</span>
                <input type="range" min="0" max="100" value={currentProps.blurIntensity || 20} onMouseDown={() => selectedAnnotation && onCommitHistory()} onChange={(e) => handlePropChange('blurIntensity', parseInt(e.target.value), true)} className="w-32 h-1 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600" />
                <span className="text-[11px] font-mono font-bold text-slate-500 w-10">{currentProps.blurIntensity || 20}</span>
              </div>
            </div>
          )}

          {/* 非模糊模式的其他配置 */}
          {!isBlurMode && (
            <div className="flex items-center gap-6 border-l border-slate-100 pl-6">
              <div className="flex items-center gap-4">
                <span className="text-[11px] font-black text-slate-400 whitespace-nowrap tracking-widest uppercase">{isTextMode ? '字号' : '粗细'}</span>
                <input type="range" min={isTextMode ? "12" : "1"} max={isTextMode ? "200" : "100"} value={isTextMode ? (currentProps.fontSize || 32) : currentProps.strokeWidth} onMouseDown={() => selectedAnnotation && onCommitHistory()} onChange={(e) => handlePropChange(isTextMode ? 'fontSize' : 'strokeWidth', parseInt(e.target.value), true)} className="w-40 h-1 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600" />
                <span className="text-[11px] font-mono font-bold text-slate-500 w-10">{isTextMode ? (currentProps.fontSize || 32) : currentProps.strokeWidth}</span>
              </div>
              {isTextMode && (
                <div className="flex items-center gap-2 border-l border-slate-100 pl-6">
                  <button 
                    onClick={toggleTextBackground} 
                    className={`p-2 rounded-xl transition-colors ${currentProps.fill ? 'bg-blue-50 text-blue-600' : 'text-slate-400 hover:bg-slate-50'}`} 
                    title="切换背景块"
                  >
                    <RectangleHorizontal size={18} />
                  </button>
                  <div className="flex items-center bg-slate-50 rounded-xl p-0.5">
                      <button onClick={() => handlePropChange('align', 'left')} className={`p-1.5 rounded-lg transition-all ${currentProps.align === 'left' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}><AlignLeft size={16}/></button>
                      <button onClick={() => handlePropChange('align', 'center')} className={`p-1.5 rounded-lg transition-all ${currentProps.align === 'center' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}><AlignCenter size={16}/></button>
                      <button onClick={() => handlePropChange('align', 'right')} className={`p-1.5 rounded-lg transition-all ${currentProps.align === 'right' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}><AlignRight size={16}/></button>
                  </div>
                  <button onClick={() => handlePropChange('fontWeight', currentProps.fontWeight === 'bold' ? 'normal' : 'bold')} className={`p-2 rounded-xl transition-colors ${currentProps.fontWeight === 'bold' ? 'bg-blue-50 text-blue-600' : 'text-slate-400 hover:bg-slate-50'}`}><Bold size={18} /></button>
                </div>
              )}
              {(activeTool === 'arrow' || currentProps.type === 'arrow') && (
                <div className="flex items-center gap-4 border-l border-slate-100 pl-6">
                  <span className="text-[11px] font-black text-slate-400 whitespace-nowrap tracking-widest uppercase">箭头</span>
                  <input type="range" min="10" max="150" value={currentProps.pointerSize || 20} onMouseDown={() => selectedAnnotation && onCommitHistory()} onChange={(e) => handlePropChange('pointerSize', parseInt(e.target.value), true)} className="w-32 h-1 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-blue-600" />
                  <span className="text-[11px] font-mono font-bold text-slate-500 w-10">{currentProps.pointerSize || 20}</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Toolbar;
