import React from 'react';
import { Product } from '../types';
import { MenuPage } from './MenuPage';

interface HomePageProps {
  onCustomizeProduct: (product: Product) => void;
  onOpenPartyModal: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({ onCustomizeProduct }) => {
  return <MenuPage onCustomizeProduct={onCustomizeProduct} showPartyTeaser />;
};

export default HomePage;
