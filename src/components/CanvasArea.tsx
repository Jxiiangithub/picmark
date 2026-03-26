import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Stage, Layer, Image as KonvaImage, Rect, Arrow, Text, Group, Transformer, Line, Circle, Ellipse } from 'react-konva';
import Konva from 'konva';
import { ImageItem, ToolType, Annotation } from '../types';

interface CanvasAreaProps {
  images: ImageItem[];
  activeTool: ToolType;
  selectedImageId: string | null;
  selectedAnnotationId: string | null;
  defaultProps: any;
  onUpdateAnnotations: (id: string, annotations: any[]) => void;
  onCommitHistory: (id: string) => void;
  onSelectImage: (id: string) => void;
  onSelectAnnotation: (id: string | null) => void;
}

const IMAGE_SPACING = 60; 
const IMAGES_PER_ROW = 5;

type CacheKey = string;
const privacyCaches: Record<CacheKey, HTMLCanvasElement> = {};

/**
 * 视觉一致性控制手柄
 */
const VertexHandle = ({ x, y, scale, onDragStart, onDragMove, onDragEnd, onMouseEnter, onMouseLeave, name = 'v-handle' }: any) => (
  <Circle 
    name={name} x={x} y={y} radius={6 / scale} fill="white" stroke="#3b82f6" strokeWidth={2 / scale} draggable 
    onDragStart={onDragStart} onDragMove={onDragMove} onDragEnd={onDragEnd} 
    onMouseEnter={(e: any) => { 
      const stage = e.target.getStage(); 
      stage.container().style.cursor = 'move'; 
      e.target.scale({ x: 1.3, y: 1.3 }); 
      onMouseEnter?.(); 
    }} 
    onMouseLeave={(e: any) => { 
      const stage = e.target.getStage(); 
      stage.container().style.cursor = 'crosshair'; 
      e.target.scale({ x: 1, y: 1 }); 
      onMouseLeave?.(); 
    }} 
    shadowBlur={4 / scale} shadowColor="rgba(0,0,0,0.2)" 
  />
);

/**
 * 30% 透明度的旋转辅助圆轨
 */
const StaticTrack = ({ x, y, radius, scale }: { x: number, y: number, radius: number, scale: number }) => {
  return (
    <Circle
      x={x} y={y} radius={radius}
      stroke="#3b82f6"
      strokeWidth={1.5 / scale}
      opacity={0.3} 
      dash={[8 / scale, 6 / scale]}
      shadowColor="rgba(0,0,0,0.05)"
      shadowBlur={4 / scale}
      listening={false}
    />
  );
};

const CanvasArea: React.FC<CanvasAreaProps> = ({ 
  images, activeTool, selectedImageId, selectedAnnotationId, defaultProps, 
  onUpdateAnnotations, onCommitHistory, onSelectImage, onSelectAnnotation 
}) => {
  const stageRef = useRef<Konva.Stage>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const [stagePos, setStagePos] = useState({ x: 50, y: 50 });
  const [scale, setScale] = useState(0.8);
  const [loadedImages, setLoadedImages] = useState<{ [id: string]: HTMLImageElement }>({});
  const [drawingAnnotation, setDrawingAnnotation] = useState<Annotation | null>(null);
  const [isPanning, setIsPanning] = useState(false);
  const [isTransforming, setIsTransforming] = useState(false);
  const [lastPointerPos, setLastPointerPos] = useState({ x: 0, y: 0 });
  const [startDragPos, setStartDragPos] = useState<{ x: number, y: number } | null>(null);
  const [editingTextId, setEditingTextId] = useState<string | null>(null);
  const [textareaPos, setTextareaPos] = useState<any>(null);

  useEffect(() => {
    images.forEach(img => {
      if (!loadedImages[img.id]) {
        const imageObj = new Image();
        imageObj.src = img.url;
        imageObj.crossOrigin = 'anonymous';
        imageObj.onload = () => setLoadedImages(prev => ({ ...prev, [img.id]: imageObj }));
      }
    });
  }, [images]);

  const getPrivacySheet = useCallback((imgId: string, type: 'gaussian' | 'pixelate', intensity: number) => {
    const key = `${imgId}_${type}_${intensity}`;
    if (privacyCaches[key]) return privacyCaches[key];
    const imgObj = loadedImages[imgId];
    if (!imgObj) return null;
    const canvas = document.createElement('canvas');
    canvas.width = imgObj.width;
    canvas.height = imgObj.height;
    const ctx = canvas.getContext('2d')!;
    if (type === 'gaussian') {
      const tempCanvas = document.createElement('canvas');
      const sampleScale = 0.5;
      tempCanvas.width = imgObj.width * sampleScale;
      tempCanvas.height = imgObj.height * sampleScale;
      const tempCtx = tempCanvas.getContext('2d')!;
      tempCtx.filter = `blur(${intensity * sampleScale}px)`;
      tempCtx.drawImage(imgObj, 0, 0, tempCanvas.width, tempCanvas.height);
      ctx.drawImage(tempCanvas, 0, 0, imgObj.width, imgObj.height);
    } else {
      const pixelSize = Math.max(1, Math.round(intensity));
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = Math.ceil(imgObj.width / pixelSize);
      tempCanvas.height = Math.ceil(imgObj.height / pixelSize);
      const tempCtx = tempCanvas.getContext('2d')!;
      tempCtx.imageSmoothingEnabled = false;
      tempCtx.drawImage(imgObj, 0, 0, tempCanvas.width, tempCanvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tempCanvas, 0, 0, imgObj.width, imgObj.height);
    }
    privacyCaches[key] = canvas;
    return canvas;
  }, [loadedImages]);

  useEffect(() => {
    if (transformerRef.current && selectedAnnotationId) {
      const stage = stageRef.current;
      if (!stage) return;
      const node = stage.findOne('.' + selectedAnnotationId);
      const ann = images.flatMap(i => i.annotations).find(a => a.id === selectedAnnotationId);
      const useDefaultTransformer = ann && (ann.type === 'text' || ann.type === 'blur');
      if (node && useDefaultTransformer) {
        transformerRef.current.nodes([node]);
        transformerRef.current.getLayer()?.batchDraw();
      } else {
        transformerRef.current.nodes([]);
      }
    } else if (transformerRef.current) {
      transformerRef.current.nodes([]);
    }
  }, [selectedAnnotationId, images, editingTextId]);

  const handleWheel = (setNewScale: number, pointer: { x: number, y: number }) => {
    const stage = stageRef.current;
    if (!stage) return;
    const oldScale = stage.scaleX();
    const mousePointTo = { x: (pointer.x - stage.x()) / oldScale, y: (pointer.y - stage.y()) / oldScale };
    setScale(Math.min(Math.max(setNewScale, 0.05), 5));
    setStagePos({ x: pointer.x - mousePointTo.x * setNewScale, y: pointer.y - mousePointTo.y * setNewScale });
  };

  const calculateImagePosition = (index: number) => {
    const col = index % IMAGES_PER_ROW;
    const row = Math.floor(index / IMAGES_PER_ROW);
    let xOffset = 0;
    for (let i = 0; i < col; i++) {
      const idx = row * IMAGES_PER_ROW + i;
      if (images[idx]) xOffset += images[idx].width + IMAGE_SPACING;
    }
    let yOffset = 0;
    for (let r = 0; r < row; r++) {
      let maxH = 0;
      for (let c = 0; c < IMAGES_PER_ROW; c++) {
        const idx = r * IMAGES_PER_ROW + c;
        if (images[idx]) maxH = Math.max(maxH, images[idx].height);
      }
      yOffset += maxH + IMAGE_SPACING;
    }
    return { x: xOffset, y: yOffset };
  };

  const imagesWithLayout = useMemo(() => {
    const list = images.map((img, index) => {
      const pos = calculateImagePosition(index);
      return { ...img, layoutX: pos.x, layoutY: pos.y };
    });
    return [...list].sort((a, b) => {
      if (a.id === selectedImageId) return 1;
      if (b.id === selectedImageId) return -1;
      return 0;
    });
  }, [images, selectedImageId]);

  const findImageAtPointer = (stagePointerX: number, stagePointerY: number) => {
    for (let i = 0; i < images.length; i++) {
      const pos = calculateImagePosition(i);
      const img = images[i];
      if (stagePointerX >= pos.x && stagePointerX <= pos.x + img.width && stagePointerY >= pos.y && stagePointerY <= pos.y + img.height) {
        return { id: img.id, index: i, pos };
      }
    }
    return null;
  };

  const startTextEdit = (node: Konva.Node, annId: string, ann: Annotation) => {
    const stage = stageRef.current;
    if (!stage) return;
    if (selectedImageId) onCommitHistory(selectedImageId);
    const textPosition = node.getAbsolutePosition();
    const stageBox = stage.container().getBoundingClientRect();
    const textRotation = node.getAbsoluteRotation();
    const currentScale = stage.scaleX();
    const baseWidth = ann.width || 200;
    const fontSize = ann.fontSize || 32;
    const padding = ann.padding || 0;
    const lineHeight = 1.2;
    const minHeightWithPadding = (fontSize * lineHeight) + (padding * 2);
    const actualHeight = Math.max(node.height(), minHeightWithPadding);
    setTextareaPos({
      x: stageBox.left + textPosition.x,
      y: stageBox.top + textPosition.y,
      width: (baseWidth + 4) * currentScale, 
      height: actualHeight * currentScale,
      rotation: textRotation,
      align: ann.align || 'left',
      fontWeight: ann.fontWeight || 'bold',
      padding: padding * currentScale
    });
    onSelectAnnotation(annId);
    setEditingTextId(annId);
  };

  const handleMouseDown = (e: any) => {
    if (editingTextId) return; 
    if (e.evt.button === 2) {
      setIsPanning(true);
      setLastPointerPos(stageRef.current?.getPointerPosition() || { x: 0, y: 0 });
      return;
    }
    const stage = stageRef.current!;
    const pointer = stage.getPointerPosition()!;
    const stagePointerX = (pointer.x - stage.x()) / stage.scaleX();
    const stagePointerY = (pointer.y - stage.y()) / stage.scaleX();
    const isTransformerHandle = e.target.getParent()?.className === 'Transformer' || e.target.className === 'Transformer';
    const isHandles = e.target.getParent()?.name() === 'handles' || e.target.name() === 'v-handle';
    if (isTransformerHandle || isHandles) return;
    if (activeTool === 'select') {
      const clickedNode = e.target;
      const annNode = clickedNode.name()?.startsWith('ann-') ? clickedNode : clickedNode.findAncestor((n: any) => n.name()?.startsWith('ann-'), true);
      const clickedAnnId = annNode?.name();
      if (clickedAnnId) {
        const ownerImage = images.find(img => img.annotations.some(ann => ann.id === clickedAnnId));
        if (ownerImage) onSelectImage(ownerImage.id);
        onSelectAnnotation(clickedAnnId);
        return;
      }
      const targetImage = findImageAtPointer(stagePointerX, stagePointerY);
      const clickedOnEmpty = e.target === stage || e.target.name() === 'background';
      if (!clickedAnnId && clickedOnEmpty && !targetImage) {
        onSelectAnnotation(null);
        onSelectImage(null as any);
      } else if (targetImage && !clickedAnnId) {
        onSelectImage(targetImage.id);
        onSelectAnnotation(null);
      }
    } else {
      const clickedNode = e.target;
      const annNode = clickedNode.name()?.startsWith('ann-') ? clickedNode : clickedNode.findAncestor((n: any) => n.name()?.startsWith('ann-'), true);
      const clickedAnnId = annNode?.name();
      if (clickedAnnId === selectedAnnotationId && clickedAnnId) return;
      setStartDragPos({ x: stagePointerX, y: stagePointerY });
    }
  };

  const handleMouseMove = (e: any) => {
    if (isPanning) {
      const stage = stageRef.current!;
      const pointer = stage.getPointerPosition()!;
      setStagePos({ x: stage.x() + (pointer.x - lastPointerPos.x), y: stage.y() + (pointer.y - lastPointerPos.y) });
      setLastPointerPos(pointer);
      return;
    }
    const stage = stageRef.current!;
    const pointer = stage.getPointerPosition()!;
    const stagePointerX = (pointer.x - stage.x()) / stage.scaleX();
    const stagePointerY = (pointer.y - stage.y()) / stage.scaleX();
    if (activeTool !== 'select' && startDragPos && !drawingAnnotation) {
      const dx = stagePointerX - startDragPos.x;
      const dy = stagePointerY - startDragPos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > 5) {
        if (selectedAnnotationId) onSelectAnnotation(null);
        const targetImage = findImageAtPointer(startDragPos.x, startDragPos.y);
        if (targetImage) {
          onSelectImage(targetImage.id);
          onCommitHistory(targetImage.id);
          let initialPoints: number[] | undefined = undefined;
          if (['line', 'arrow'].includes(activeTool)) initialPoints = [0, 0, 0, 0];
          if (activeTool === 'triangle') initialPoints = [0, 0, 0, 0, 0, 0];
          const localX = startDragPos.x - targetImage.pos.x;
          const localY = startDragPos.y - targetImage.pos.y;
          const newAnn: Annotation = {
            id: 'ann-' + Math.random().toString(36).substr(2, 9),
            type: activeTool, x: localX, y: localY,
            width: activeTool === 'text' ? 500 : 0, height: activeTool === 'text' ? 100 : 0, 
            points: initialPoints, text: '', color: defaultProps.color,
            fill: activeTool === 'text' ? defaultProps.fill : undefined,
            strokeWidth: defaultProps.strokeWidth, fontSize: defaultProps.fontSize || 32,
            pointerSize: activeTool === 'arrow' ? (defaultProps.pointerSize || 20) : undefined,
            align: defaultProps.align || 'left', fontWeight: defaultProps.fontWeight || 'bold',
            padding: activeTool === 'text' ? (defaultProps.padding || 10) : 0,
            blurType: activeTool === 'blur' ? defaultProps.blurType : undefined,
            blurIntensity: activeTool === 'blur' ? defaultProps.blurIntensity : undefined,
            blurShape: activeTool === 'blur' ? defaultProps.blurShape : undefined
          };
          setDrawingAnnotation(newAnn);
        }
      }
    }
    if (!drawingAnnotation || !selectedImageId) return;
    const imgIndex = images.findIndex(img => img.id === selectedImageId);
    if (imgIndex === -1) return;
    const pos = calculateImagePosition(imgIndex);
    const localX = stagePointerX - pos.x;
    const localY = stagePointerY - pos.y;
    setDrawingAnnotation(prev => {
      if (!prev) return null;
      const startX = startDragPos!.x - pos.x;
      const startY = startDragPos!.y - pos.y;
      const rawDX = localX - startX;
      const rawDY = localY - startY;
      if (['rect', 'blur', 'circle', 'triangle', 'line', 'arrow'].includes(prev.type)) {
        const nx = Math.min(startX, localX);
        const ny = Math.min(startY, localY);
        const nw = Math.max(2, Math.abs(rawDX));
        const nh = Math.max(2, Math.abs(rawDY));
        const updates: any = { x: nx, y: ny, width: nw, height: nh };
        if (prev.type === 'triangle') updates.points = [nw / 2, 0, 0, nh, nw, nh];
        else if (prev.type === 'line' || prev.type === 'arrow') updates.points = [startX - nx, startY - ny, localX - nx, localY - ny];
        return { ...prev, ...updates };
      }
      return prev;
    });
  };

  const handleMouseUp = (e: any) => {
    if (isPanning) setIsPanning(false);
    if (activeTool !== 'select' && startDragPos && !drawingAnnotation) onSelectAnnotation(null);
    if (drawingAnnotation && selectedImageId) {
      const img = images.find(i => i.id === selectedImageId);
      if (img) {
        onUpdateAnnotations(selectedImageId, [...img.annotations, drawingAnnotation]);
        onSelectAnnotation(drawingAnnotation.id);
        if (drawingAnnotation.type === 'text') {
           setTimeout(() => {
             const stage = stageRef.current;
             if (stage) {
               const node = stage.findOne('.' + drawingAnnotation.id);
               if (node) startTextEdit(node, drawingAnnotation.id, drawingAnnotation);
             }
           }, 50);
        }
      }
    }
    setDrawingAnnotation(null);
    setStartDragPos(null);
  };

  const updateAnn = (imgId: string, annId: string, updates: any) => {
    const img = images.find(i => i.id === imgId);
    if (img) onUpdateAnnotations(imgId, img.annotations.map(a => a.id === annId ? { ...a, ...updates } : a));
  };

  const renderShapeCore = (ann: Annotation, imgObj: HTMLImageElement, isEditing: boolean, isGhost: boolean = false, imgId: string, displayWidth: number) => {
    const isSelected = selectedAnnotationId === ann.id;
    const isInteractive = activeTool === 'select' || isSelected;
    const useCenterPivot = !['text'].includes(ann.type);
    const shapeKey = isGhost ? `${ann.id}-ghost` : ann.id;
    const common = {
      name: ann.id,
      x: useCenterPivot ? ann.x + ann.width / 2 : ann.x,
      y: useCenterPivot ? ann.y + ann.height / 2 : ann.y,
      offsetX: useCenterPivot ? ann.width / 2 : 0,
      offsetY: useCenterPivot ? ann.height / 2 : 0,
      rotation: ann.rotation || 0,
      scaleX: ann.scaleX || 1, scaleY: ann.scaleY || 1,
      opacity: isEditing ? 0 : 1,
      listening: !isGhost && isInteractive,
      draggable: !isGhost && !isEditing && isSelected,
      onClick: (e: any) => { 
        if (isGhost || !isInteractive) return;
        e.cancelBubble = true;
        if (activeTool === 'text' && ann.type === 'text' && isSelected) {
          const node = e.target.getParent()?.name() === ann.id ? e.target.getParent() : e.target;
          startTextEdit(node, ann.id, ann);
        } else if (activeTool === 'select') {
          onSelectImage(imgId);
          onSelectAnnotation(ann.id);
        }
      },
      onDblClick: (e: any) => { 
        if (!isGhost && ann.type === 'text' && isInteractive) {
          const node = e.target.getParent()?.name() === ann.id ? e.target.getParent() : e.target;
          startTextEdit(node, ann.id, ann);
        }
      },
      onMouseEnter: (e: any) => {
        if (!isGhost && isInteractive) {
          const stage = e.target.getStage();
          stage.container().style.cursor = isSelected ? 'move' : 'pointer';
        }
      },
      onMouseLeave: (e: any) => {
        if (!isGhost) {
          const stage = e.target.getStage();
          stage.container().style.cursor = activeTool === 'select' ? 'default' : 'crosshair';
        }
      },
      onDragStart: (e: any) => { if (selectedImageId) onCommitHistory(selectedImageId); e.cancelBubble = true; },
      onDragMove: (e: any) => { 
        if (selectedImageId) {
          const nx = useCenterPivot ? e.target.x() - ann.width/2 : e.target.x();
          const ny = useCenterPivot ? e.target.y() - ann.height/2 : e.target.y();
          updateAnn(selectedImageId, ann.id, { x: nx, y: ny });
        }
      },
      onDragEnd: (e: any) => { 
        if (selectedImageId) {
          const nx = useCenterPivot ? e.target.x() - ann.width/2 : e.target.x();
          const ny = useCenterPivot ? e.target.y() - ann.height/2 : e.target.y();
          updateAnn(selectedImageId, ann.id, { x: nx, y: ny });
        }
      }
    };

    switch (ann.type) {
      case 'rect': return <Rect key={shapeKey} {...common} width={ann.width} height={ann.height} stroke={ann.color} strokeWidth={ann.strokeWidth} />;
      case 'circle': 
        return (
          <Group key={shapeKey} {...common} width={ann.width} height={ann.height}>
            <Ellipse x={ann.width / 2} y={ann.height / 2} radiusX={Math.abs(ann.width) / 2} radiusY={Math.abs(ann.height) / 2} fill="transparent" />
            <Ellipse x={ann.width / 2} y={ann.height / 2} radiusX={Math.abs(ann.width) / 2} radiusY={Math.abs(ann.height) / 2} stroke={ann.color} strokeWidth={ann.strokeWidth} />
          </Group>
        );
      case 'triangle': return <Line key={shapeKey} {...common} points={ann.points || [0, 0, 0, 0, 0, 0]} closed={true} stroke={ann.color} strokeWidth={ann.strokeWidth} />;
      case 'line': return <Line key={shapeKey} {...common} points={ann.points || [0,0,0,0]} stroke={ann.color} strokeWidth={ann.strokeWidth} />;
      case 'arrow': return <Arrow key={shapeKey} {...common} points={ann.points || [0,0,0,0]} stroke={ann.color} fill={ann.color} strokeWidth={ann.strokeWidth} pointerLength={ann.pointerSize || 20} pointerWidth={ann.pointerSize || 20} />;
      case 'text': 
        return (
          <Group key={shapeKey} {...common}>
             <Rect fill={ann.fill || "transparent"} cornerRadius={8} />
             <Text 
               text={ann.text || ''} fontSize={ann.fontSize || 32} fontFamily="'Noto Sans SC', sans-serif" fontStyle={ann.fontWeight || 'bold'}
               fill={ann.color} width={ann.width || 200} padding={ann.padding || 0} wrap="word" align={ann.align || 'left'} lineHeight={1.2}
               ref={(node) => {
                 if (node) {
                   const parent = node.getParent();
                   if (parent) {
                     const bg = parent.findOne('Rect');
                     if (bg) {
                       const textWidth = node.getTextWidth();
                       const p = node.padding();
                       const cw = node.width();
                       const aw = textWidth + p * 2;
                       const ah = node.height();
                       bg.width(aw); bg.height(ah);
                       const align = node.align();
                       if (align === 'center') bg.x((cw - aw) / 2); else if (align === 'right') bg.x(cw - aw); else bg.x(0);
                     }
                   }
                 }
               }}
             />
          </Group>
        );
      case 'blur': 
        const intensity = ann.blurIntensity || 20;
        const displayScale = displayWidth / imgObj.width;
        const filterIntensity = intensity / displayScale;
        const sheet = getPrivacySheet(imgId, ann.blurType || 'gaussian', filterIntensity);
        const blurPattern = sheet;

        if (ann.blurShape === 'circle') {
          return (
            <Group key={shapeKey} {...common} opacity={1} width={ann.width} height={ann.height}>
              <Ellipse 
                x={ann.width / 2} y={ann.height / 2} radiusX={Math.abs(ann.width) / 2} radiusY={Math.abs(ann.height) / 2} 
                fillPatternImage={blurPattern as any} 
                fillPatternScale={{ x: displayScale, y: displayScale }}
                fillPatternOffset={{ x: (ann.x + ann.width / 2) / displayScale, y: (ann.y + ann.height / 2) / displayScale }} 
                fillPatternRepeat="no-repeat"
              />
            </Group>
          );
        }
        const blurCommon = { 
          ...common, 
          opacity: 1,
          fillPatternImage: blurPattern as any, 
          fillPatternScale: { x: displayScale, y: displayScale },
          fillPatternOffset: { x: ann.x / displayScale, y: ann.y / displayScale }, 
          fillPatternRepeat: 'no-repeat' 
        };
        return <Rect key={shapeKey} {...blurCommon} width={ann.width} height={ann.height} />;
      default: return null;
    }
  };

  const renderHandles = (ann: Annotation, imgId: string, imageX: number, imageY: number) => {
    const isSelected = selectedAnnotationId === ann.id;
    const isEditing = editingTextId === ann.id;
    if (!isSelected || isEditing) return null;
    if (ann.type === 'text' || ann.type === 'blur') return null;
    const handles: React.ReactNode[] = [];
    const rotation = ann.rotation || 0;
    const rad = (rotation * Math.PI) / 180;
    const cx = ann.x + ann.width / 2;
    const cy = ann.y + ann.height / 2;
    const rotatePoint = (lx: number, ly: number) => {
      const dx = lx - ann.width / 2;
      const dy = ly - ann.height / 2;
      return {
        rx: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
        ry: cy + dx * Math.sin(rad) + dy * Math.cos(rad)
      };
    };
    const diagonal = Math.sqrt(Math.pow(ann.width, 2) + Math.pow(ann.height, 2));
    const trackRadius = (diagonal / 2) + (30 / scale);
    const rotPosX = cx + trackRadius * Math.sin(rad);
    const rotPosY = cy - trackRadius * Math.cos(rad);
    handles.push(
      <Group key="rot-system">
        <StaticTrack x={cx} y={cy} radius={trackRadius} scale={scale} />
        <VertexHandle 
          x={rotPosX} y={rotPosY} scale={scale}
          onDragStart={() => onCommitHistory(imgId)}
          onDragMove={(e: any) => {
            const stage = e.target.getStage();
            const pos = stage.getPointerPosition();
            if (!pos) return;
            const sx = (pos.x - stage.x()) / stage.scaleX() - imageX;
            const sy = (pos.y - stage.y()) / stage.scaleY() - imageY;
            const angle = Math.atan2(sy - cy, sx - cx) * 180 / Math.PI + 90;
            updateAnn(imgId, ann.id, { rotation: angle });
          }}
        />
      </Group>
    );
    if (['triangle', 'line', 'arrow'].includes(ann.type)) {
      const p = ann.points || [];
      for (let i = 0; i < p.length / 2; i++) {
        const { rx, ry } = rotatePoint(p[i * 2], p[i * 2 + 1]);
        handles.push(
          <VertexHandle 
            key={i} x={rx} y={ry} scale={scale}
            onDragStart={() => onCommitHistory(imgId)} 
            onDragMove={(e: any) => {
              const stage = e.target.getStage();
              const pos = stage.getPointerPosition();
              if (!pos) return;
              const sx = (pos.x - stage.x()) / stage.scaleX() - imageX;
              const sy = (pos.y - stage.y()) / stage.scaleY() - imageY;
              const nx = sx - cx, ny = sy - cy;
              const lx = nx * Math.cos(-rad) - ny * Math.sin(-rad) + ann.width / 2;
              const ly = nx * Math.sin(-rad) + ny * Math.cos(-rad) + ann.height / 2;
              const currentPoints = [...(ann.points || [])];
              currentPoints[i * 2] = lx; 
              currentPoints[i * 2 + 1] = ly;
              let minX = currentPoints[0], maxX = currentPoints[0];
              let minY = currentPoints[1], maxY = currentPoints[1];
              for (let j = 0; j < currentPoints.length / 2; j++) {
                minX = Math.min(minX, currentPoints[j*2]);
                maxX = Math.max(maxX, currentPoints[j*2]);
                minY = Math.min(minY, currentPoints[j*2+1]);
                maxY = Math.max(maxY, currentPoints[j*2+1]);
              }
              const newWidth = Math.max(2, maxX - minX);
              const newHeight = Math.max(2, maxY - minY);
              const normalizedPoints = [];
              for (let j = 0; j < currentPoints.length / 2; j++) {
                normalizedPoints.push(currentPoints[j*2] - minX);
                normalizedPoints.push(currentPoints[j*2+1] - minY);
              }
              const worldDX = minX * Math.cos(rad) - minY * Math.sin(rad);
              const worldDY = minX * Math.sin(rad) + minY * Math.cos(rad);
              updateAnn(imgId, ann.id, { x: ann.x + worldDX, y: ann.y + worldDY, width: newWidth, height: newHeight, points: normalizedPoints });
            }} 
          />
        );
      }
    } else if (ann.type === 'rect' || ann.type === 'circle') {
      const axialHandles = [{ lx: ann.width / 2, ly: 0, id: 't' }, { lx: ann.width, ly: ann.height / 2, id: 'r' }, { lx: ann.width / 2, ly: ann.height, id: 'b' }, { lx: 0, ly: ann.height / 2, id: 'l' }];
      const cornerHandles = ann.type === 'rect' ? [{ lx: 0, ly: 0, id: '0' }, { lx: ann.width, ly: 0, id: '1' }, { lx: 0, ly: ann.height, id: '2' }, { lx: ann.width, ly: ann.height, id: '3' }] : [];
      const allHandles = [...axialHandles, ...cornerHandles];
      allHandles.forEach(c => {
        const { rx, ry } = rotatePoint(c.lx, c.ly);
        handles.push(
          <VertexHandle 
            key={c.id} x={rx} y={ry} scale={scale}
            onDragStart={() => onCommitHistory(imgId)} 
            onDragMove={(e: any) => {
              const stage = e.target.getStage();
              const pointer = stage.getPointerPosition();
              if (!pointer) return;
              const sx = (pointer.x - stage.x()) / stage.scaleX() - imageX;
              const sy = (pointer.y - stage.y()) / stage.scaleY() - imageY;
              const dx = sx - cx, dy = sy - cy;
              let lx_off = dx * Math.cos(-rad) - dy * Math.sin(-rad);
              let ly_off = dx * Math.sin(-rad) + dy * Math.cos(-rad);
              if (c.id === 't' || c.id === 'b') lx_off = 0; 
              if (c.id === 'l' || c.id === 'r') ly_off = 0; 
              const lX = lx_off + ann.width / 2;
              const lY = ly_off + ann.height / 2;
              let { x, y, width, height } = ann;
              if (c.id === 't' || c.id === '0' || c.id === '1') { height += (y - (ann.y + lY)); y = ann.y + lY; }
              if (c.id === 'b' || c.id === '2' || c.id === '3') { height = lY; }
              if (c.id === 'l' || c.id === '0' || c.id === '2') { width += (x - (ann.x + lX)); x = ann.x + lX; }
              if (c.id === 'r' || c.id === '1' || c.id === '3') { width = lX; }
              updateAnn(imgId, ann.id, { x, y, width: Math.max(5, width), height: Math.max(5, height) });
            }} 
          />
        );
      });
    }
    return <Group key={`${ann.id}-handles`} name="handles">{handles}</Group>;
  };

  const handleTextareaBlur = (e: React.FocusEvent<HTMLTextAreaElement>) => {
    if (editingTextId && selectedImageId) {
      updateAnn(selectedImageId, editingTextId, { text: e.target.value });
      setEditingTextId(null); setTextareaPos(null); 
    }
  };

  const currentEditingAnn = editingTextId && selectedImageId ? images.find(i => i.id === selectedImageId)?.annotations.find(a => a.id === editingTextId) : null;

  return (
    <div className="flex-1 overflow-hidden relative" onContextMenu={(e) => e.preventDefault()}>
      <Stage 
        ref={stageRef} width={window.innerWidth} height={window.innerHeight} 
        scaleX={scale} scaleY={scale} x={stagePos.x} y={stagePos.y} 
        onWheel={(e) => { 
          e.evt.preventDefault(); 
          const pointer = stageRef.current?.getPointerPosition(); 
          if (pointer) handleWheel(e.evt.deltaY > 0 ? scale / 1.1 : scale * 1.1, pointer); 
        }} 
        onMouseDown={handleMouseDown} onMouseMove={handleMouseMove} onMouseUp={handleMouseUp}
      >
        <Layer>
          {imagesWithLayout.map((img) => {
            const x = img.layoutX;
            const y = img.layoutY;
            const imgObj = loadedImages[img.id];
            const isImageSelected = selectedImageId === img.id;
            const sortedAnnotations = [...img.annotations].sort((a, b) => (a.type === 'blur' && b.type !== 'blur') ? -1 : (a.type !== 'blur' && b.type === 'blur' ? 1 : 0));
            return (
              <Group key={`${img.id}-body`} x={x} y={y}>
                <Group y={-40} x={0}>
                   <Rect fill={isImageSelected ? "#3b82f6" : "#1e293b"} height={32} width={Math.min(img.width, 300)} cornerRadius={8} />
                   <Text text={img.name} fill="white" fontSize={14} fontStyle="bold" x={12} y={9} width={Math.min(img.width, 300)-24} wrap="none" ellipsis />
                </Group>
                <Rect name="background" x={-5} y={-5} width={img.width + 10} height={img.height + 10} fill="white" shadowBlur={30} shadowColor="rgba(0,0,0,0.15)" cornerRadius={10} stroke={isImageSelected ? '#3b82f6' : '#cbd5e1'} strokeWidth={isImageSelected ? 4 : 1} onClick={() => onSelectImage(img.id)} />
                <Group clip={isImageSelected ? undefined : { x: 0, y: 0, width: img.width, height: img.height }}>
                  {imgObj && <KonvaImage image={imgObj} width={img.width} height={img.height} onClick={() => onSelectImage(img.id)} />}
                  {imgObj && sortedAnnotations.map(ann => renderShapeCore(ann, imgObj, editingTextId === ann.id, false, img.id, img.width))}
                  {isImageSelected && drawingAnnotation && imgObj && renderShapeCore(drawingAnnotation, imgObj, false, false, img.id, img.width)}
                </Group>
              </Group>
            );
          })}
          
          {imagesWithLayout.map((img) => {
            const isImageSelected = selectedImageId === img.id;
            if (!isImageSelected) return null;
            const x = img.layoutX;
            const y = img.layoutY;
            const activeAnn = img.annotations.find(a => a.id === selectedAnnotationId);
            return (
              <Group key={`${img.id}-overlay`} x={x} y={y} listening={true}>
                {img.annotations.map(ann => renderHandles(ann, img.id, x, y))}
                <Transformer 
                  ref={transformerRef} rotateEnabled={true} anchorSize={10} anchorCornerRadius={5} padding={4} borderStroke="#3b82f6" anchorStroke="#3b82f6" ignoreStroke={true} keepRatio={false} 
                  enabledAnchors={activeAnn?.type === 'text' ? ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'middle-right'] : ['top-left', 'top-right', 'bottom-left', 'bottom-right']}
                  listening={!editingTextId} onTransformStart={() => setIsTransforming(true)}
                  onTransform={(e) => {
                    const node = e.target;
                    if (node instanceof Konva.Group) {
                      const textNode = node.findOne('Text') as Konva.Text;
                      const rectNode = node.findOne('Rect') as Konva.Rect;
                      if (!textNode) return;
                      if (transformerRef.current?.getActiveAnchor() === 'middle-right') {
                        const newWidth = Math.max(20, node.width() * node.scaleX());
                        node.setAttrs({ width: newWidth, scaleX: 1 });
                        textNode.width(newWidth);
                        const aw = textNode.getTextWidth() + textNode.padding() * 2;
                        if (rectNode) {
                          rectNode.width(aw);
                          const al = textNode.align();
                          if (al === 'center') rectNode.x((newWidth - aw) / 2); else if (al === 'right') rectNode.x(newWidth - aw); else rectNode.x(0);
                        }
                      }
                    }
                  }}
                  onTransformEnd={(e) => {
                    const node = e.target; if (!selectedAnnotationId) return;
                    onCommitHistory(img.id);
                    const scaleX = node.scaleX(), scaleY = node.scaleY();
                    const finalWidth = Math.round(node.width() * scaleX), finalHeight = Math.round(node.height() * scaleY);
                    
                    const ann = images.flatMap(i => i.annotations).find(a => a.id === selectedAnnotationId);
                    const isCentered = ann && !['text'].includes(ann.type);
                    const savedX = isCentered ? node.x() - finalWidth / 2 : node.x();
                    const savedY = isCentered ? node.y() - finalHeight / 2 : node.y();

                    node.setAttrs({ scaleX: 1, scaleY: 1, width: finalWidth, height: finalHeight });
                    if (node instanceof Konva.Group) {
                      const textNode = node.findOne('Text') as Konva.Text;
                      if (textNode) {
                        const fs = Math.round(textNode.fontSize() * scaleY), p = Math.round(textNode.padding() * scaleY);
                        textNode.setAttrs({ width: finalWidth, fontSize: fs, padding: p });
                        updateAnn(img.id, selectedAnnotationId, { x: savedX, y: savedY, rotation: node.rotation(), width: finalWidth, fontSize: fs, padding: p });
                      } else {
                        updateAnn(img.id, selectedAnnotationId, { x: savedX, y: savedY, rotation: node.rotation(), width: finalWidth, height: finalHeight });
                      }
                    } else {
                      updateAnn(img.id, selectedAnnotationId, { x: savedX, y: savedY, rotation: node.rotation(), width: finalWidth, height: finalHeight });
                    }
                    setIsTransforming(false);
                  }}
                  onMouseEnter={() => { if (transformerRef.current) transformerRef.current.getStage()!.container().style.cursor = 'move'; }}
                  onMouseLeave={() => { if (transformerRef.current) transformerRef.current.getStage()!.container().style.cursor = activeTool === 'select' ? 'default' : 'crosshair'; }}
                  boundBoxFunc={(oldBox, newBox) => (newBox.width < 10 || newBox.height < 10) ? oldBox : newBox}
                />
              </Group>
            );
          })}
        </Layer>
      </Stage>
      {editingTextId && currentEditingAnn && textareaPos && (
        <textarea
          autoFocus onFocus={(e) => e.currentTarget.select()} className="fixed z-[60] bg-transparent border-none outline-none overflow-hidden resize-none box-border"
          style={{
            left: textareaPos.x, top: textareaPos.y, width: textareaPos.width, height: 'auto', minHeight: textareaPos.height, 
            transform: `rotate(${textareaPos.rotation}deg)`, transformOrigin: '0 0', fontSize: `${(currentEditingAnn.fontSize || 32) * scale}px`,
            color: currentEditingAnn.color, fontFamily: "'Noto Sans SC', sans-serif", textAlign: (currentEditingAnn.align === 'justify' ? 'justify' : currentEditingAnn.align) as any,
            fontWeight: currentEditingAnn.fontWeight === 'bold' ? 'bold' : 'normal', padding: `${textareaPos.padding}px`, lineHeight: 1.2, 
            whiteSpace: 'pre-wrap', wordWrap: 'break-word', display: 'block'
          }}
          placeholder="请输入文字..." defaultValue={currentEditingAnn.text} onBlur={handleTextareaBlur}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) e.currentTarget.blur(); }}
          onInput={(e) => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = Math.max(e.currentTarget.scrollHeight, textareaPos.height) + 'px'; }}
        />
      )}
    </div>
  );
};

export default CanvasArea;