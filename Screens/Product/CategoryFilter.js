import React from 'react';
import { StyleSheet, TouchableOpacity, ScrollView, View, Text } from 'react-native';
import { useAppTheme } from '../../Context/Store/AppTheme';

const CategoryFilter = (props) => {
  const { colors } = useAppTheme();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
    >
      <View style={styles.row}>
        <TouchableOpacity
          onPress={() => {
            props.categoryFilter('all');
            props.setActive(-1);
          }}
          style={[
            styles.chip,
            props.active === -1
              ? { backgroundColor: colors.primary, borderColor: colors.primary }
              : { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <Text
            style={[
              styles.text,
              { color: props.active === -1 ? colors.primaryText : colors.text },
            ]}
          >
            All
          </Text>
        </TouchableOpacity>

        {props.categories.map((item, idx) => {
          const catId = item.id || item._id;
          const isActive = props.active === idx;
          return (
            <TouchableOpacity
              key={catId}
              onPress={() => {
                props.categoryFilter(catId);
                props.setActive(idx);
              }}
              style={[
                styles.chip,
                isActive
                  ? { backgroundColor: colors.primary, borderColor: colors.primary }
                  : { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text
                style={[
                  styles.text,
                  { color: isActive ? colors.primaryText : colors.text },
                ]}
              >
                {item.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  scroll: { marginBottom: 8 },
  row: { flexDirection: 'row', paddingHorizontal: 10, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  active: { backgroundColor: '#0F766E', borderColor: '#0F766E' },
  inactive: { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1' },
  text: { fontSize: 12, fontWeight: '600', color: '#334155' },
  activeText: { color: '#FFFFFF' },
});

export default CategoryFilter;
