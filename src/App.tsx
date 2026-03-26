import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar';
import RightSidebar from './components/RightSidebar';
import CanvasArea from './components/CanvasArea';
import Toolbar from './components/Toolbar';
import { ImageItem, ToolType, Annotation, HistoryMap } from './types';
import { KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Konva from 'konva';

const MAX_HISTORY = 100;

const App: React.FC = () => {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [histories, setHistories] = useState<HistoryMap>({});
  const [redoHistories, setRedoHistories] = useState<HistoryMap>({});
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<ToolType>('select');
  
  const [isResizeEnabled, setIsResizeEnabled] = useState(true);
  const [globalWidth, setGlobalWidth] = useState(1080);
  const prevGlobalWidthRef = useRef(1080);
  const prevResizeEnabledRef = useRef(true);

  // 折叠状态
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  // 处理来自 Chrome 插件的截图
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('source') === 'extension' && typeof chrome !== 'undefined' && chrome.storage) {
      chrome.storage.local.get(['capturedImage'], (result) => {
        const dataUrl = result.capturedImage as string;
        if (dataUrl) {
          const img = new Image();
          img.src = dataUrl;
          img.onload = () => {
            const newImage: ImageItem = {
              id: 'img-' + Math.random().toString(36).substr(2, 9),
              name: `Screenshot_${new Date().toLocaleTimeString().replace(/:/g, '-')}.png`,
              url: dataUrl,
              width: img.width,
              height: img.height,
              originalWidth: img.width,
              originalHeight: img.height,
              annotations: [],
            };
            setImages(prev => [...prev, newImage]);
            setSelectedImageId(newImage.id);
            // 清理存储
            chrome.storage.local.remove(['capturedImage']);
          };
        }
      });
    }
  }, []);

  const [defaultProps, setDefaultProps] = useState({
    color: '#ff4d4f', // 统一默认红色
    fill: undefined,  // 默认无背景
    strokeWidth: 8,
    fontSize: 32,     
    align: 'left',
    fontWeight: 'bold',
    pointerSize: 20,
    padding: 10,
    // 模糊默认属性
    blurType: 'gaussian' as 'gaussian' | 'pixelate',
    blurIntensity: 20,
    blurShape: 'rect' as 'rect' | 'circle'
  });

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const saveImageHistory = useCallback((imageId: string, currentAnnotations: Annotation[]) => {
    setHistories(prev => {
      const imgHistory = prev[imageId] || [];
      const newHistory = [JSON.parse(JSON.stringify(currentAnnotations)), ...imgHistory].slice(0, MAX_HISTORY);
      return { ...prev, [imageId]: newHistory };
    });
    setRedoHistories(prev => {
      const next = { ...prev };
      delete next[imageId];
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    if (!selectedImageId) return;
    const imgHistory = histories[selectedImageId];
    if (!imgHistory || imgHistory.length === 0) return;
    
    const [previousAnnotations, ...remainingHistory] = imgHistory;
    const currentImg = images.find(img => img.id === selectedImageId);
    
    if (currentImg) {
      setRedoHistories(prev => {
        const imgRedo = prev[selectedImageId] || [];
        return { ...prev, [selectedImageId]: [JSON.parse(JSON.stringify(currentImg.annotations)), ...imgRedo].slice(0, MAX_HISTORY) };
      });
      
      setImages(prev => prev.map(img => img.id === selectedImageId ? { ...img, annotations: previousAnnotations } : img));
      setHistories(prev => ({ ...prev, [selectedImageId]: remainingHistory }));
      setSelectedAnnotationId(null);
    }
  }, [selectedImageId, histories, images]);

  const redo = useCallback(() => {
    if (!selectedImageId) return;
    const imgRedo = redoHistories[selectedImageId];
    if (!imgRedo || imgRedo.length === 0) return;

    const [nextAnnotations, ...remainingRedo] = imgRedo;
    const currentImg = images.find(img => img.id === selectedImageId);

    if (currentImg) {
      setHistories(prev => {
        const imgHistory = prev[selectedImageId] || [];
        return { ...prev, [selectedImageId]: [JSON.parse(JSON.stringify(currentImg.annotations)), ...imgHistory].slice(0, MAX_HISTORY) };
      });

      setImages(prev => prev.map(img => img.id === selectedImageId ? { ...img, annotations: nextAnnotations } : img));
      setRedoHistories(prev => ({ ...prev, [selectedImageId]: remainingRedo }));
      setSelectedAnnotationId(null);
    }
  }, [selectedImageId, redoHistories, images]);

  const deleteSelectedAnnotation = useCallback(() => {
    if (!selectedImageId || !selectedAnnotationId) return;
    const img = images.find(i => i.id === selectedImageId);
    if (img) {
      saveImageHistory(selectedImageId, img.annotations);
      const newAnns = img.annotations.filter(a => a.id !== selectedAnnotationId);
      setImages(prev => prev.map(i => i.id === selectedImageId ? { ...i, annotations: newAnns } : i));
      setSelectedAnnotationId(null);
    }
  }, [selectedImageId, selectedAnnotationId, images, saveImageHistory]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isInput = e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement;
      if ((e.ctrlKey || e.metaKey)) {
        if (e.key === 'z' && !e.shiftKey) {
          e.preventDefault();
          undo();
        } else if (e.key === 'y' || (e.key === 'z' && e.shiftKey)) {
          e.preventDefault();
          redo();
        }
      }
      if (!isInput && (e.key === 'Backspace' || e.key === 'Delete')) {
        if (selectedAnnotationId) {
          e.preventDefault();
          deleteSelectedAnnotation();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, deleteSelectedAnnotation, selectedAnnotationId]);

  useEffect(() => {
    if (isResizeEnabled) {
      const resizeJustEnabled = !prevResizeEnabledRef.current;
      setImages(prevImages => prevImages.map(img => {
        const currentTargetWidth = globalWidth;
        const currentImgWidth = img.width;
        if (currentImgWidth === currentTargetWidth && !resizeJustEnabled) return img;

        const annotationScaleFactor = currentTargetWidth / currentImgWidth;
        const newWidth = currentTargetWidth;
        const newHeight = Math.round(img.height * annotationScaleFactor);

        const scaledAnnotations = img.annotations.map(ann => ({
          ...ann,
          x: Math.round(ann.x * annotationScaleFactor),
          y: Math.round(ann.y * annotationScaleFactor),
          width: Math.round(ann.width * annotationScaleFactor),
          height: Math.round(ann.height * annotationScaleFactor),
          strokeWidth: Math.round(ann.strokeWidth * annotationScaleFactor),
          fontSize: ann.fontSize ? Math.round(ann.fontSize * annotationScaleFactor) : undefined,
          pointerSize: ann.pointerSize ? Math.round(ann.pointerSize * annotationScaleFactor) : undefined,
          points: ann.points ? ann.points.map(p => Math.round(p * annotationScaleFactor)) : undefined,
          padding: ann.padding ? Math.round(ann.padding * annotationScaleFactor) : undefined,
          blurIntensity: ann.blurIntensity ? Math.round(ann.blurIntensity * annotationScaleFactor) : undefined
        }));

        return { ...img, width: newWidth, height: newHeight, annotations: scaledAnnotations };
      }));
    } else if (prevResizeEnabledRef.current === true) {
      setImages(prevImages => prevImages.map(img => {
        if (img.width === img.originalWidth) return img;
        const annotationScaleFactor = img.originalWidth / img.width;
        const scaledAnnotations = img.annotations.map(ann => ({
          ...ann,
          x: Math.round(ann.x * annotationScaleFactor),
          y: Math.round(ann.y * annotationScaleFactor),
          width: Math.round(ann.width * annotationScaleFactor),
          height: Math.round(ann.height * annotationScaleFactor),
          strokeWidth: Math.round(ann.strokeWidth * annotationScaleFactor),
          fontSize: ann.fontSize ? Math.round(ann.fontSize * annotationScaleFactor) : undefined,
          pointerSize: ann.pointerSize ? Math.round(ann.pointerSize * annotationScaleFactor) : undefined,
          points: ann.points ? ann.points.map(p => Math.round(p * annotationScaleFactor)) : undefined,
          padding: ann.padding ? Math.round(ann.padding * annotationScaleFactor) : undefined,
          blurIntensity: ann.blurIntensity ? Math.round(ann.blurIntensity * annotationScaleFactor) : undefined
        }));
        return { ...img, width: img.originalWidth, height: img.originalHeight, annotations: scaledAnnotations };
      }));
    }
    prevGlobalWidthRef.current = globalWidth;
    prevResizeEnabledRef.current = isResizeEnabled;
  }, [globalWidth, isResizeEnabled]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    const newImages: ImageItem[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await new Promise((resolve) => { img.onload = resolve; });
      let displayWidth = img.width;
      let displayHeight = img.height;
      if (isResizeEnabled) {
        const scale = globalWidth / img.width;
        displayWidth = globalWidth;
        displayHeight = Math.round(img.height * scale);
      }
      newImages.push({
        id: 'img-' + Math.random().toString(36).substr(2, 9),
        name: file.name,
        url: url,
        width: displayWidth,
        height: displayHeight,
        originalWidth: img.width,
        originalHeight: img.height,
        originalFile: file,
        annotations: [],
      });
    }
    setImages((prev) => [...prev, ...newImages]);
    
    // 修复点：清空 input 的 value，确保下次选择相同文件时仍能触发 onChange 事件
    e.target.value = '';
  };

  /**
   * 生成全图隐私底片辅助函数 (导出专用)
   */
  const createPrivacySheetForExport = (imgObj: HTMLImageElement, type: 'gaussian' | 'pixelate', intensity: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = imgObj.width;
    canvas.height = imgObj.height;
    const ctx = canvas.getContext('2d')!;

    if (type === 'gaussian') {
      ctx.filter = `blur(${intensity}px)`;
      ctx.drawImage(imgObj, 0, 0);
    } else {
      const pixelSize = Math.max(1, Math.round(intensity / 2));
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = Math.ceil(imgObj.width / pixelSize);
      tempCanvas.height = Math.ceil(imgObj.height / pixelSize);
      const tempCtx = tempCanvas.getContext('2d')!;
      tempCtx.imageSmoothingEnabled = false;
      tempCtx.drawImage(imgObj, 0, 0, tempCanvas.width, tempCanvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tempCanvas, 0, 0, tempCanvas.width, tempCanvas.height, 0, 0, canvas.width, canvas.height);
    }
    return canvas;
  };

  const renderImageToBlob = async (imageItem: ImageItem): Promise<Blob> => {
    return new Promise((resolve) => {
      const container = document.createElement('div');
      const stage = new Konva.Stage({
        container: container,
        width: imageItem.width,
        height: imageItem.height,
      });
      const layer = new Konva.Layer();
      stage.add(layer);
      
      const imgObj = new Image();
      imgObj.src = imageItem.url;
      imgObj.crossOrigin = 'anonymous';
      imgObj.onload = () => {
        const kImg = new Konva.Image({ image: imgObj, width: imageItem.width, height: imageItem.height });
        layer.add(kImg);
        
        const sortedAnns = [...imageItem.annotations].sort((a, b) => {
          if (a.type === 'blur' && b.type !== 'blur') return -1;
          if (a.type !== 'blur' && b.type === 'blur') return 1;
          return 0;
        });

        const exportPrivacyCache: Record<string, HTMLCanvasElement> = {};

        sortedAnns.forEach(ann => {
          let node: any = null;
          const common = { 
            x: ann.x + ann.width / 2, 
            y: ann.y + ann.height / 2, 
            offsetX: ann.width / 2,
            offsetY: ann.height / 2,
            rotation: ann.rotation || 0, 
            scaleX: ann.scaleX || 1, 
            scaleY: ann.scaleY || 1 
          };

          if (ann.type === 'rect') {
            node = new Konva.Rect({ ...common, width: ann.width, height: ann.height, stroke: ann.color, strokeWidth: ann.strokeWidth });
          } else if (ann.type === 'circle') {
            const g = new Konva.Group({ ...common, width: ann.width, height: ann.height });
            const e = new Konva.Ellipse({ 
              x: ann.width / 2, y: ann.height / 2, 
              radiusX: Math.abs(ann.width) / 2, radiusY: Math.abs(ann.height) / 2, 
              stroke: ann.color, strokeWidth: ann.strokeWidth 
            });
            g.add(e);
            node = g;
          } else if (ann.type === 'triangle') {
            node = new Konva.Line({ ...common, points: ann.points || [0,0,0,0,0,0], closed: true, stroke: ann.color, strokeWidth: ann.strokeWidth });
          } else if (ann.type === 'line') {
            node = new Konva.Line({ ...common, points: ann.points || [0,0,0,0], stroke: ann.color, strokeWidth: ann.strokeWidth });
          } else if (ann.type === 'arrow') {
            node = new Konva.Arrow({ ...common, points: ann.points || [0,0,0,0], stroke: ann.color, fill: ann.color, strokeWidth: ann.strokeWidth, pointerLength: ann.pointerSize || 20, pointerWidth: ann.pointerSize || 20 });
          } else if (ann.type === 'text') {
             const textGroup = new Konva.Group({ 
               x: ann.x, y: ann.y, rotation: ann.rotation || 0, scaleX: ann.scaleX || 1, scaleY: ann.scaleY || 1 
             });
             const textNode = new Konva.Text({
               text: ann.text || '', fontSize: ann.fontSize || 32, fontFamily: "'Noto Sans SC', sans-serif",
               fontStyle: ann.fontWeight || 'bold', fill: ann.color, width: ann.width || 200,
               align: ann.align || 'left', wrap: 'word', padding: ann.padding || 0
             });
             if (ann.fill) {
               const rect = new Konva.Rect({
                 width: textNode.width(), height: textNode.height(), fill: ann.fill, cornerRadius: 8
               });
               textGroup.add(rect);
             }
             textGroup.add(textNode);
             node = textGroup;
          } else if (ann.type === 'blur') {
            const intensity = ann.blurIntensity || 20;
            const type = ann.blurType || 'gaussian';
            const displayScale = imageItem.width / imgObj.width;
            const filterIntensity = intensity / displayScale;
            const cacheKey = `${type}_${filterIntensity}`;
            
            if (!exportPrivacyCache[cacheKey]) {
              exportPrivacyCache[cacheKey] = createPrivacySheetForExport(imgObj, type, filterIntensity);
            }
            const privacySheet = exportPrivacyCache[cacheKey];

            const g = new Konva.Group({ ...common, width: ann.width, height: ann.height });
            if (ann.blurShape === 'circle') {
              const e = new Konva.Ellipse({ 
                x: ann.width / 2, y: ann.height / 2, 
                radiusX: Math.abs(ann.width) / 2, radiusY: Math.abs(ann.height) / 2, 
                fillPatternImage: privacySheet as any, 
                fillPatternScale: { x: displayScale, y: displayScale },
                fillPatternOffset: { x: (ann.x + ann.width / 2) / displayScale, y: (ann.y + ann.height / 2) / displayScale },
                fillPatternRepeat: 'no-repeat'
              });
              g.add(e);
            } else {
              const r = new Konva.Rect({ 
                x: 0, y: 0, width: ann.width, height: ann.height,
                fillPatternImage: privacySheet as any, 
                fillPatternScale: { x: displayScale, y: displayScale },
                fillPatternOffset: { x: ann.x / displayScale, y: ann.y / displayScale },
                fillPatternRepeat: 'no-repeat'
              });
              g.add(r);
            }
            node = g;
          }
          if (node) layer.add(node);
        });
        layer.draw();
        stage.toBlob({ callback: (blob) => { if (blob) resolve(blob); stage.destroy(); }, mimeType: 'image/png' });
      };
    });
  };

  const currentImage = useMemo(() => images.find(img => img.id === selectedImageId) || null, [images, selectedImageId]);
  const selectedAnnotation = useMemo(() => currentImage?.annotations.find(a => a.id === selectedAnnotationId) || null, [currentImage, selectedAnnotationId]);

  const handleUpdateAnnotations = (imageId: string, annotations: Annotation[]) => {
    setImages(prev => prev.map(img => img.id === imageId ? { ...img, annotations } : img));
    setRedoHistories(prev => {
      const next = { ...prev };
      delete next[imageId];
      return next;
    });
  };

  const handleCommitHistory = useCallback((imageId: string) => {
    const img = images.find(i => i.id === imageId);
    if (img) {
      saveImageHistory(imageId, img.annotations);
    }
  }, [images, saveImageHistory]);

  const handleAnnotationUpdate = (updates: Partial<Annotation>) => {
    if (!selectedImageId || !selectedAnnotationId) return;
    const img = images.find(i => i.id === selectedImageId);
    if (img) {
      const newAnns = img.annotations.map(ann => ann.id === selectedAnnotationId ? { ...ann, ...updates } : ann);
      setImages(prev => prev.map(i => i.id === selectedImageId ? { ...i, annotations: newAnns } : i));
      setRedoHistories(prev => {
        const next = { ...prev };
        delete next[selectedImageId];
        return next;
      });
    }
  };

  const handleImagesOrderChange = (newImages: ImageItem[]) => setImages(newImages);
  const handleImageRename = (id: string, name: string) => setImages(prev => prev.map(img => img.id === id ? { ...img, name } : img));
  const handleImageDelete = (id: string) => {
    setImages(prev => prev.filter(img => img.id !== id));
    setHistories(prev => { const next = { ...prev }; delete next[id]; return next; });
    setRedoHistories(prev => { const next = { ...prev }; delete next[id]; return next; });
    if(selectedImageId === id) setSelectedImageId(null);
  };

  const canUndoCurrent = !!(selectedImageId && histories[selectedImageId]?.length > 0);
  const canRedoCurrent = !!(selectedImageId && redoHistories[selectedImageId]?.length > 0);

  return (
    <div className="flex h-screen w-screen bg-slate-100 overflow-hidden font-sans text-slate-900">
      <input id="file-upload" type="file" multiple className="hidden" accept="image/*" onChange={handleFileUpload} />
      <div className={`transition-all duration-300 ease-in-out h-full ${leftCollapsed ? 'w-0' : 'w-80'} overflow-hidden border-r border-slate-200 bg-white flex-shrink-0 relative z-20`}>
        <div className="w-80 h-full">
          <Sidebar 
            images={images} selectedImageId={selectedImageId}
            onSelectImage={(id) => { setSelectedImageId(id); setSelectedAnnotationId(null); }}
            onRename={handleImageRename} onDelete={handleImageDelete}
            onUpload={() => document.getElementById('file-upload')?.click()}
            setImages={setImages} isResizeEnabled={isResizeEnabled} setIsResizeEnabled={setIsResizeEnabled}
            globalWidth={globalWidth} setGlobalWidth={setGlobalWidth} renderImageToBlob={renderImageToBlob}
          />
        </div>
      </div>
      <div className="flex-1 min-w-0 relative flex flex-col h-full bg-slate-200 shadow-inner">
        <Toolbar 
          activeTool={activeTool} 
          onToolChange={(tool) => { setActiveTool(tool); setSelectedAnnotationId(null); }} 
          defaultProps={defaultProps} 
          setDefaultProps={setDefaultProps} 
          selectedAnnotation={selectedAnnotation}
          onUpdateAnnotation={handleAnnotationUpdate} 
          onCommitHistory={() => selectedImageId && handleCommitHistory(selectedImageId)}
          canUndo={canUndoCurrent} onUndo={undo} canRedo={canRedoCurrent} onRedo={redo}
        />
        <CanvasArea 
          images={images} activeTool={activeTool} selectedImageId={selectedImageId}
          selectedAnnotationId={selectedAnnotationId} defaultProps={defaultProps}
          onUpdateAnnotations={handleUpdateAnnotations} 
          onCommitHistory={handleCommitHistory}
          onSelectImage={setSelectedImageId} onSelectAnnotation={setSelectedAnnotationId}
        />
        <button onClick={() => setLeftCollapsed(!leftCollapsed)} className="absolute bottom-6 left-6 z-40 p-2 bg-white/80 backdrop-blur-md border border-slate-200 rounded-xl shadow-lg hover:bg-white hover:scale-110 active:scale-95 transition-all text-slate-600">
          {leftCollapsed ? <ChevronRight size={20} /> : <ChevronLeft size={20} />}
        </button>
        <button onClick={() => setRightCollapsed(!rightCollapsed)} className="absolute bottom-6 right-6 z-40 p-2 bg-white/80 backdrop-blur-md border border-slate-200 rounded-xl shadow-lg hover:bg-white hover:scale-110 active:scale-95 transition-all text-slate-600">
          {rightCollapsed ? <ChevronLeft size={20} /> : <ChevronRight size={20} />}
        </button>
      </div>
      <div className={`transition-all duration-300 ease-in-out h-full ${rightCollapsed ? 'w-0' : 'w-72'} overflow-hidden border-l border-slate-200 bg-white flex-shrink-0 relative z-20`}>
        <div className="w-72 h-full">
          <RightSidebar 
            currentImage={currentImage} selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={setSelectedAnnotationId} 
            onUpdateAnnotations={(anns) => selectedImageId && handleUpdateAnnotations(selectedImageId, anns)}
            onDeleteAnnotation={(id) => { 
              if (selectedImageId) {
                handleCommitHistory(selectedImageId);
                handleUpdateAnnotations(selectedImageId, currentImage?.annotations.filter(a => a.id !== id) || []); 
              }
            }}
          />
        </div>
      </div>
    </div>
  );
};

export default App;