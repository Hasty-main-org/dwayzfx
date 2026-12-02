import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight } from 'lucide-react';
import { CourseItem } from '../types';
import { CourseDiagram } from './CourseDiagram';

interface CourseCardProps {
  course: CourseItem;
  onViewCourse: (course: CourseItem) => void;
  variant?: 'dark' | 'light';
}

export const CourseCard: React.FC<CourseCardProps> = ({
  course,
  onViewCourse,
  variant = 'light',
}) => {
  const isDark = variant === 'dark';

  return (
    <motion.article
      whileHover={{ y: -3 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={`group flex flex-col justify-between overflow-hidden rounded-2xl border transition-colors duration-150 ${
        isDark
          ? 'border-[#F4BE2C]/25 bg-[#07152B] hover:border-[#F4BE2C]/70'
          : 'border-[#07152B]/12 bg-white hover:border-[#D99B13]'
      }`}
    >
      <div>
        <CourseDiagram type={course.diagram} className="aspect-[2/1] w-full" />

        <div className="p-6">
          <div
            className={`flex items-center gap-2 text-xs font-medium tracking-wide ${
              isDark ? 'text-[#B8C2D2]' : 'text-[#475569]'
            }`}
          >
            <span className="font-mono-tabular font-semibold text-[#D99B13]">
              Module {course.order}
            </span>
            <span aria-hidden="true">·</span>
            <span>{course.level}</span>
          </div>

          <h3
            className={`mt-2.5 font-display text-xl font-semibold leading-snug ${
              isDark ? 'text-white' : 'text-[#030B1C]'
            }`}
          >
            {course.title}
          </h3>

          <p
            className={`mt-2.5 text-sm leading-relaxed ${
              isDark ? 'text-[#B8C2D2]' : 'text-[#334155]'
            }`}
          >
            {course.description}
          </p>
        </div>
      </div>

      <div
        className={`border-t px-6 py-4 ${
          isDark ? 'border-white/10' : 'border-[#07152B]/10'
        }`}
      >
        <button
          type="button"
          onClick={() => onViewCourse(course)}
          className={`inline-flex min-h-[40px] items-center gap-2 text-sm font-semibold transition-colors duration-150 cursor-pointer ${
            isDark
              ? 'text-[#F4BE2C] hover:text-white'
              : 'text-[#030B1C] hover:text-[#D99B13]'
          }`}
        >
          <span>View Course</span>
          <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </button>
      </div>
    </motion.article>
  );
};

