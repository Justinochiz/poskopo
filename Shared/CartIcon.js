import React from 'react';
import { StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import { Badge } from 'react-native-paper';

const CartIcon = () => {
  const items = useSelector((state) => state.cartItems?.items || []);
  const count = items.reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);

  if (!count) return null;

  return (
    <Badge size={18} style={styles.badge}>
      {count}
    </Badge>
  );
};

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    backgroundColor: '#DC2626',
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
});

export default CartIcon;
