import React from 'react';
import Glass from './Glass';
import { LineTypeControl, LineTypeControlProps, ZoomControl, ZoomControlProps } from './MapControls';

/** Line type and zoom at hand, beside the bottom bar. Where they do not fit, they are in "mais". */
export default function CanvasControls({ lineType, onChangeLineType, ...zoom }: LineTypeControlProps & ZoomControlProps) {
  return (
    <div className="col-start-1 row-start-1 justify-self-start hidden desk:@min-[46rem]:flex flex-col @min-[62rem]:flex-row items-start gap-2">
      <Glass className="p-0.5 pointer-events-auto">
        <LineTypeControl lineType={lineType} onChangeLineType={onChangeLineType} />
      </Glass>
      <Glass className="p-1.5 pointer-events-auto">
        <ZoomControl {...zoom} />
      </Glass>
    </div>
  );
}
