import React, { memo } from 'react';
import { MindMap, MindMapNode } from '../types';
import { getConnectorPath } from '../utils/connector';
import { FONT_FAMILY, measureTopic } from '../utils/measure';
import { DEFAULT_LINE_COLOR } from '../utils/palette';

/** A size is the same object until a font arrives and everything has to be measured again */
type TopicSize = ReturnType<typeof measureTopic>;

interface TopicProps {
  topic: MindMapNode;
  size: TopicSize;
  isSelected: boolean;
  onPress: (e: React.PointerEvent, topicId: string) => void;
  onEdit: (topicId: string) => void;
}

/** Drawn again only when it changes, and not when the map moves around it. */
export const Topic = memo(function Topic({ topic, size, isSelected, onPress, onEdit }: TopicProps) {
  return (
    <div
      data-topic={topic.id}
      className="absolute mind-map-node select-none"
      style={{
        left: topic.x,
        top: topic.y,
        transform: 'translate(-50%, -50%)',
        zIndex: isSelected ? 50 : 10,
      }}
    >
      <div
        onPointerDown={e => onPress(e, topic.id)}
        onDoubleClick={e => {
          e.stopPropagation();
          onEdit(topic.id);
        }}
        className={`
          shadow-md text-center select-none cursor-pointer flex flex-col justify-center items-center relative
          topic outline-3 ${isSelected ? 'outline-offset-4 outline-accent' : 'outline-offset-0 outline-transparent hover:shadow-lg'}
        `}
        style={{
          width: size.width,
          height: size.height,
          borderWidth: size.borderWidth,
          borderStyle: topic.shape === 'cloud' ? 'dashed' : 'solid',
          borderRadius: size.radius,
          fontFamily: FONT_FAMILY,
          lineHeight: `${size.lineHeight}px`,
          backgroundColor: topic.color,
          color: topic.textColor,
          borderColor: topic.borderColor,
          fontSize: `${topic.fontSize}px`,
          fontWeight: topic.isBold ? '700' : '400',
          fontStyle: topic.isItalic ? 'italic' : 'normal',
        }}
        id={`node-${topic.id}`}
      >
        {/* Already broken into lines by measureTopic: the browser must not wrap again */}
        {size.lines.map((line, i) => (
          <span key={i} className="block whitespace-pre pointer-events-none">
            {line || '\u200b'}
          </span>
        ))}
      </div>
    </div>
  );
});

interface ConnectorProps {
  parent: MindMapNode;
  topic: MindMapNode;
  lineType: MindMap['lineType'];
  /** Not used here: they are what tells that it has to be drawn again */
  parentSize: TopicSize;
  size: TopicSize;
}

export const Connector = memo(function Connector({ parent, topic, lineType }: ConnectorProps) {
  return (
    <path data-line={topic.id} d={getConnectorPath(parent, topic, lineType)} fill={topic.lineColor || DEFAULT_LINE_COLOR} />
  );
});
