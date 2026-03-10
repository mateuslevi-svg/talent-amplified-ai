import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { MapPin, Clock, Users, ArrowRight } from "lucide-react";
import type { Job } from "@/lib/mock-data";

interface JobCardProps {
  job: Job;
  index: number;
}

const JobCard = ({ job, index }: JobCardProps) => {
  const daysAgo = Math.floor(
    (Date.now() - new Date(job.publishedAt).getTime()) / (1000 * 60 * 60 * 24)
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
    >
      <Link
        to={`/vaga/${job.id}`}
        className="group block rounded-xl border border-border bg-card p-5 shadow-card transition-all hover:border-primary/20 hover:shadow-elevated"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex items-center gap-2">
              <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {job.area}
              </span>
              <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {job.type}
              </span>
              <span className="rounded-md bg-secondary px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                {job.level}
              </span>
            </div>

            <h3 className="font-heading text-base font-semibold text-foreground group-hover:text-primary transition-colors">
              {job.title}
            </h3>
            <p className="mt-0.5 text-sm text-muted-foreground">{job.company}</p>

            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {job.location}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" />
                {daysAgo === 0 ? "Hoje" : `${daysAgo}d atrás`}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {job.applicants} candidatos
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {job.skills.slice(0, 4).map((skill) => (
                <span
                  key={skill}
                  className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] font-medium text-foreground"
                >
                  {skill}
                </span>
              ))}
              {job.skills.length > 4 && (
                <span className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px] text-muted-foreground">
                  +{job.skills.length - 4}
                </span>
              )}
            </div>
          </div>

          <div className="hidden flex-col items-end justify-between self-stretch sm:flex">
            <p className="text-sm font-semibold text-foreground">{job.salaryRange}</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-secondary text-muted-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
              <ArrowRight className="h-4 w-4" />
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
};

export default JobCard;
