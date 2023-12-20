import React from 'react';
import Lottie from 'lottie-react';
import animation from '../assets/404.json';

export default function ErrorPage() {
  return (
    <div className="pt-8">
      <div>
        <Lottie animationData={animation} className="h-[50vh]" />
      </div>
    </div>
  );
}
