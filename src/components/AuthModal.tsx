import React from 'react';
import { useApp } from '../context/AppContext';
import { RoleLoginView } from './RoleLoginView';

export const AuthModal: React.FC = () => {
  const { isAuthModalOpen, setIsAuthModalOpen } = useApp();

  if (!isAuthModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0F17] overflow-y-auto animate-fadeIn"
      role="dialog"
      aria-modal="true"
      aria-label="Opsly Authentication"
    >
      <RoleLoginView
        initialMode="signin"
        onBack={() => setIsAuthModalOpen(false)}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={() => setIsAuthModalOpen(false)}
      />
    </div>
  );
};
