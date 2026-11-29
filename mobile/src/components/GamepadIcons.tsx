import React from 'react';
import Svg, { Path, Rect, Circle } from 'react-native-svg';

interface IconProps {
  size?: number;
  color?: string;
}

export const XboxControllerIcon: React.FC<IconProps> = ({ size = 26, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M6.5 6h11a4.5 4.5 0 0 1 4.4 5.45l-.85 4.25a2.8 2.8 0 0 1-4.88 1.28L14.2 14.8H9.8l-1.97 2.18a2.8 2.8 0 0 1-4.88-1.28L2.1 11.45A4.5 4.5 0 0 1 6.5 6Z"
      stroke={color}
      strokeWidth={1.8}
      strokeLinejoin="round"
    />
    <Path d="M7.5 9.5v3M6 11h3" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    <Circle cx="15.5" cy="10" r="0.9" fill={color} />
    <Circle cx="17.5" cy="11.5" r="0.9" fill={color} />
  </Svg>
);

export const CrosshairIcon: React.FC<IconProps> = ({ size = 24, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="7.5" stroke={color} strokeWidth={1.8} />
    <Circle cx="12" cy="12" r="2.2" fill={color} />
    <Path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const SteeringWheelIcon: React.FC<IconProps> = ({ size = 26, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9" stroke={color} strokeWidth={2} />
    <Circle cx="12" cy="12" r="2.2" stroke={color} strokeWidth={1.6} />
    <Path d="M3.5 10.5h17M12 14.2V21" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const MouseBasicIcon: React.FC<IconProps> = ({ size = 24, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="6" y="3" width="12" height="18" rx="6" stroke={color} strokeWidth={1.8} />
    <Path d="M12 7v3" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

export const MissileFireIcon: React.FC<IconProps> = ({ size = 26, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M15.5 4.5c2.2 0 4 1.8 4 4 0 3.2-2.7 6.3-6.5 9.2l-3.7-3.7C12.2 10.2 15.3 7.5 15.5 4.5Z"
      stroke={color}
      strokeWidth={1.8}
      strokeLinejoin="round"
    />
    <Path d="M9.3 14l-3.8 1.2 2.5-3.6M10 14.7l-1.2 3.8 3.6-2.5" stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
    <Circle cx="15" cy="9" r="1.2" fill={color} />
  </Svg>
);

export const SprintIcon: React.FC<IconProps> = ({ size = 24, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="15" cy="5.5" r="2" fill={color} />
    <Path
      d="M8.5 10.5l3.5-1.5 2.5 3 3.5.5M12 12l-2.5 5-3.5 1.5M13.5 13.5l2.5 5.5"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const BoltIcon: React.FC<IconProps> = ({ size = 20, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M13 2L4.5 13.5h6.5L10 22l9.5-12h-6.5L13 2Z"
      fill={color}
    />
  </Svg>
);

export const GasPedalIcon: React.FC<IconProps> = ({ size = 28, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M7 4l10-1.5 1.5 17.5-13 1L7 4Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    <Path d="M8.5 8.5h7.5M8 12.5h8M7.5 16.5h8.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const BrakePedalIcon: React.FC<IconProps> = ({ size = 26, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="4.5" y="6" width="15" height="12" rx="3" stroke={color} strokeWidth={1.8} />
    <Path d="M7.5 10h9M7.5 14h9" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const HandbrakeIcon: React.FC<IconProps> = ({ size = 22, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M5 17h14M10 17l6.5-10" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
    <Circle cx="17" cy="6.5" r="1.8" fill={color} />
  </Svg>
);

export const KeyboardMiniIcon: React.FC<IconProps> = ({ size = 20, color = '#e5e5ea' }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x="3" y="6" width="18" height="12" rx="2.5" stroke={color} strokeWidth={1.8} />
    <Path d="M6.5 10h1.5M11.2 10h1.5M16 10h1.5M7 14h10" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

export const VolumeIcon: React.FC<IconProps & { up?: boolean }> = ({
  size = 20,
  color = '#e5e5ea',
  up = true,
}) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 9.5h4l5-4v13l-5-4H4v-5Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    {up ? (
      <Path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    ) : (
      <Path d="M16.5 10a3 3 0 0 1 0 4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    )}
  </Svg>
);

