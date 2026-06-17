import { joinApiBase } from './joinApiBase.js';

// web 部署:VITE_API_BASE 未设 → 空 → 同源 /api/*
// app 构建:build:app 注入 VITE_API_BASE=https://uvera.ai → 绝对地址
export const API_BASE = (import.meta.env?.VITE_API_BASE || '').replace(/\/+$/, '');

export const apiUrl = (path) => joinApiBase(API_BASE, path);
