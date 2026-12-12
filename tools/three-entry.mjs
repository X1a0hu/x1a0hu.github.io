// Bundled to a classic script so the viewer works with file:// as well as Pages.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

window.THREE = { ...THREE, RoundedBoxGeometry, OrbitControls, RoomEnvironment, GLTFExporter };
